import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';

const STDERR_TAIL_CHARS = 2000;

interface RunProcessOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly timeoutMs: number;
  readonly redact?: readonly string[];
  readonly onStdoutLine?: (line: string) => void;
}

interface ProcessResult {
  readonly stdout: string;
}

class ProcessError extends Error {
  public constructor(
    message: string,
    public readonly stderr: string,
  ) {
    super(message);
    this.name = 'ProcessError';
  }
}

function tail(text: string): string {
  return text.length > STDERR_TAIL_CHARS ? text.slice(-STDERR_TAIL_CHARS) : text;
}

function redact(text: string, secrets: readonly string[] = []): string {
  return secrets.reduce((result, secret) => result.replaceAll(secret, '<redacted>'), text);
}

function describeExit(
  command: string,
  code: number | null,
  timedOut: boolean,
  output: string,
): string {
  const reason = timedOut ? `${command} timed out` : `${command} exited with code ${String(code)}`;
  const lastLine = output.split('\n').at(-1);

  return lastLine ? `${reason}: ${lastLine}` : reason;
}

function collectStdout(stream: Readable, onLine?: (line: string) => void): () => string {
  let collected = '';
  let pending = '';

  stream.setEncoding('utf8').on('data', (chunk: string) => {
    if (!onLine) {
      collected += chunk;
      return;
    }

    const lines = (pending + chunk).split('\n');

    pending = lines.pop() ?? '';
    lines.forEach((line) => onLine(line.trim()));
  });

  return () => collected;
}

function runProcess(options: RunProcessOptions): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(options.command, options.args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = collectStdout(child.stdout, options.onStdoutLine);
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, options.timeoutMs);

    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr = tail(stderr + chunk)));
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new ProcessError(`${options.command} could not start: ${error.message}`, stderr));
    });
    child.on('close', (code) => {
      clearTimeout(timer);

      if (code === 0 && !timedOut) {
        resolve({ stdout: stdout() });
        return;
      }

      const output = redact(stderr.trim(), options.redact);

      reject(new ProcessError(describeExit(options.command, code, timedOut, output), output));
    });
  });
}

export { ProcessError, runProcess };

export type { ProcessResult, RunProcessOptions };

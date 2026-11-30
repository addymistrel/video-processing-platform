import { processVideoJobSchema } from '@platform/contracts';
import type { ProcessVideoJob } from '@platform/contracts';

function parseJobMessage(message: { readonly content: Buffer }): ProcessVideoJob | null {
  try {
    const parsed = processVideoJobSchema.safeParse(JSON.parse(message.content.toString('utf8')));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export { parseJobMessage };

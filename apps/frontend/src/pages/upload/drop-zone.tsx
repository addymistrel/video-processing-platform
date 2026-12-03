import type { DragEvent, HTMLAttributes, ReactElement, RefObject } from 'react';
import { useRef, useState } from 'react';

interface DropZoneProps {
  readonly onFiles: (files: readonly File[]) => void;
}

function UploadIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-10 text-indigo-500"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
      />
    </svg>
  );
}

function useDropTarget(
  onFiles: DropZoneProps['onFiles'],
  openPicker: () => void,
): { readonly dragging: boolean; readonly handlers: HTMLAttributes<HTMLDivElement> } {
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    onFiles([...event.dataTransfer.files]);
  };

  const handlers: HTMLAttributes<HTMLDivElement> = {
    onClick: openPicker,
    onKeyDown: (event) => (event.key === 'Enter' || event.key === ' ') && openPicker(),
    onDragOver: (event) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop,
  };

  return { dragging, handlers };
}

function DropZone({ onFiles }: DropZoneProps): ReactElement {
  const input = useRef<HTMLInputElement>(null);
  const { dragging, handlers } = useDropTarget(onFiles, () => input.current?.click());
  const tone = dragging
    ? 'border-indigo-500 bg-indigo-50'
    : 'border-slate-300 bg-white hover:border-indigo-400';

  return (
    <div
      role="button"
      tabIndex={0}
      {...handlers}
      className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition ${tone}`}
    >
      <UploadIcon />
      <div>
        <p className="font-medium text-slate-800">Drop videos here or click to choose</p>
        <p className="text-sm text-slate-500">Several files at once, up to 10 GB each</p>
      </div>
      <FileInput inputRef={input} onFiles={onFiles} />
    </div>
  );
}

function FileInput({
  inputRef,
  onFiles,
}: DropZoneProps & { readonly inputRef: RefObject<HTMLInputElement | null> }): ReactElement {
  return (
    <input
      ref={inputRef}
      type="file"
      accept="video/*"
      multiple
      hidden
      onChange={(event) => {
        onFiles([...(event.target.files ?? [])]);
        event.target.value = '';
      }}
    />
  );
}

export { DropZone };

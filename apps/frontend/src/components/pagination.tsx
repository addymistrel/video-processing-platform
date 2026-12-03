import type { ReactElement } from 'react';

interface PaginationProps {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}

function Pagination({ page, limit, total, onPage }: PaginationProps): ReactElement | null {
  const pages = Math.max(1, Math.ceil(total / limit));

  if (pages <= 1) {
    return null;
  }

  return (
    <nav className="flex items-center justify-between gap-4" aria-label="Pagination">
      <button
        type="button"
        className="btn-secondary"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <span className="text-sm text-slate-500">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        className="btn-secondary"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}

export { Pagination };

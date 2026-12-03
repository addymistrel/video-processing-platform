import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { EmptyState } from '../components/feedback';

function NotFoundPage(): ReactElement {
  return (
    <EmptyState title="Page not found">
      <Link to="/" className="btn-primary">
        Back to library
      </Link>
    </EmptyState>
  );
}

export { NotFoundPage };

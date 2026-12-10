import { describe, expect, it } from 'vitest';

import { hasActiveFilters, toApiQuery, withFilter } from '../src/lib/video-filters';

function apiQuery(search: string): Record<string, string> {
  return Object.fromEntries(toApiQuery(new URLSearchParams(search)));
}

describe('toApiQuery', () => {
  it('defaults to the newest first page', () => {
    expect(apiQuery('')).toEqual({ sort: 'createdAt', order: 'desc', page: '1', limit: '12' });
  });

  it('maps the UI filters to API parameters', () => {
    expect(
      apiQuery('q=%20cat%20&status=READY&quality=720&length=medium&sort=popular&page=3'),
    ).toEqual({
      q: 'cat',
      status: 'READY',
      minHeight: '720',
      minDuration: '60',
      maxDuration: '600',
      sort: 'viewCount',
      order: 'desc',
      page: '3',
      limit: '12',
    });
    expect(apiQuery('quality=sd')).toMatchObject({ maxHeight: '479' });
  });

  it('turns dates into whole-day boundaries', () => {
    const query = apiQuery('from=2026-12-01&to=2026-12-01');

    expect(new Date(query['createdFrom']!).getHours()).toBe(0);
    expect(new Date(query['createdTo']!).getHours()).toBe(23);
  });

  it('ignores unknown or invalid values', () => {
    expect(apiQuery('status=LOST&quality=8k&sort=random&page=-2&from=yesterday')).toEqual({
      sort: 'createdAt',
      order: 'desc',
      page: '1',
      limit: '12',
    });
  });
});

describe('withFilter', () => {
  it('sets or clears a filter and goes back to page 1', () => {
    const start = new URLSearchParams('q=cat&page=4');

    expect(withFilter(start, 'status', 'READY').toString()).toBe('q=cat&status=READY');
    expect(withFilter(start, 'q', '').toString()).toBe('');
    expect(withFilter(start, 'page', '5').toString()).toBe('q=cat&page=5');
  });

  it('knows when filters are active', () => {
    expect(hasActiveFilters(new URLSearchParams('sort=title&page=2'))).toBe(false);
    expect(hasActiveFilters(new URLSearchParams('length=long'))).toBe(true);
  });
});

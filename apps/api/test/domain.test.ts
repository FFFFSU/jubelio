import { describe, expect, it } from 'vitest';
import { hasAtMostTwoDecimals } from '../src/domain/amount';
import { pageMeta, pageOffset } from '../src/domain/pagination';

describe('pageMeta', () => {
  it('reports more pages while items remain', () => {
    expect(pageMeta(1, 8, 20)).toEqual({ page: 1, limit: 8, total: 20, hasMore: true });
  });
  it('has no more on the exact last page', () => {
    expect(pageMeta(2, 10, 20).hasMore).toBe(false);
  });
  it('has no more past the end or when empty', () => {
    expect(pageMeta(5, 10, 20).hasMore).toBe(false);
    expect(pageMeta(1, 10, 0).hasMore).toBe(false);
  });
});

describe('pageOffset', () => {
  it('starts at 0 and steps by limit', () => {
    expect(pageOffset({ page: 1, limit: 8 })).toBe(0);
    expect(pageOffset({ page: 3, limit: 8 })).toBe(16);
  });
});

describe('hasAtMostTwoDecimals', () => {
  it.each([0, 1, 19.99, 0.1, 0.01, 9999999999.99])('accepts %s', (v) => {
    expect(hasAtMostTwoDecimals(v)).toBe(true);
  });
  it.each([1.999, 0.001, 19.995])('rejects %s', (v) => {
    expect(hasAtMostTwoDecimals(v)).toBe(false);
  });
});

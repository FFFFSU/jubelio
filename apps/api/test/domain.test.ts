import { describe, expect, it } from 'vitest';
import { calculateAmount, hasAtMostTwoDecimals } from '../src/domain/amount';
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

describe('calculateAmount', () => {
  it('multiplies price by a positive qty', () => {
    expect(calculateAmount(10, 3)).toBe(30);
  });
  it('is negative for stock out', () => {
    expect(calculateAmount(10, -2)).toBe(-20);
  });
  it('has no floating point error on decimals', () => {
    expect(0.1 * 3).not.toBe(0.3); // the bug this guards against
    expect(calculateAmount(19.99, 3)).toBe(59.97);
    expect(calculateAmount(0.1, 3)).toBe(0.3);
    expect(calculateAmount(19.99, -3)).toBe(-59.97);
  });
  it('rounds the price to whole cents (half up)', () => {
    expect(calculateAmount(2.675, 1)).toBe(2.68);
    expect(calculateAmount(1.005, 2)).toBe(2.02);
    expect(calculateAmount(1.004, 1)).toBe(1);
  });
  it('stays exact at the largest storable price', () => {
    expect(calculateAmount(9999999999.99, 1)).toBe(9999999999.99);
  });
});

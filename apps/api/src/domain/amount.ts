// A JSON number has at most 2 decimals iff rounding it to 2 decimals gives back the same double.
export function hasAtMostTwoDecimals(value: number): boolean {
  return Number(value.toFixed(2)) === value;
}

// toPrecision(15) drops float noise first, so 2.675 (stored as 2.67499999...) becomes 268 cents.
export function toCents(value: number): number {
  return Math.round(Number((value * 100).toPrecision(15)));
}

// amount = price × qty, done in integer cents so 19.99 × 3 is exactly 59.97.
export function calculateAmount(price: number, qty: number): number {
  return (toCents(price) * qty) / 100;
}

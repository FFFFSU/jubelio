// A JSON number has at most 2 decimals iff rounding it to 2 decimals gives back the same double.
export function hasAtMostTwoDecimals(value: number): boolean {
  return Number(value.toFixed(2)) === value;
}

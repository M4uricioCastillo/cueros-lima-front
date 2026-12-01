/** Rounds a monetary amount to 2 decimals (half-up), per Anexo A. */
export const r2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

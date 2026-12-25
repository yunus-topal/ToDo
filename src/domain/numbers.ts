/** Reads a typed amount. Accepts a decimal comma. Returns null for anything that isn't a number. */
export function parseAmount(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(cleaned) ? Number(cleaned) : null;
}

/** Hides floating point noise, such as 0.1 + 0.2. */
export function formatAmount(amount: number): string {
  return String(Math.round(amount * 100) / 100);
}

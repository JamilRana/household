/**
 * Money formatting. Set NEXT_PUBLIC_DEFAULT_CURRENCY (e.g. "BDT", "EUR") to change the
 * app-wide default; defaults to "BDT" (Bangladeshi Taka).
 */
export const DEFAULT_CURRENCY = process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || "BDT";

export function getCurrencySymbol(currency: string = DEFAULT_CURRENCY): string {
  if (currency === "BDT") return "৳";
  if (currency === "USD") return "$";
  if (currency === "EUR") return "€";
  if (currency === "GBP") return "£";
  try {
    return (
      new Intl.NumberFormat(undefined, { style: "currency", currency })
        .formatToParts(0)
        .find((p) => p.type === "currency")?.value || currency
    );
  } catch {
    return currency;
  }
}

export function formatMoney(
  amount: number | string | { toString(): string },
  currency: string = DEFAULT_CURRENCY,
  opts: { cents?: boolean } = {}
): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  try {
    if (currency === "BDT") {
      const formatted = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: opts.cents === false ? 0 : 2,
        maximumFractionDigits: opts.cents === false ? 0 : 2,
      }).format(n);
      return `৳${formatted}`;
    }
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: opts.cents === false ? 0 : undefined,
      maximumFractionDigits: opts.cents === false ? 0 : undefined,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

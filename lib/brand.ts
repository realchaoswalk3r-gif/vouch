const configuredName = process.env.NEXT_PUBLIC_PRODUCT_NAME?.trim();
const configuredMark = process.env.NEXT_PUBLIC_PRODUCT_MARK?.trim();

export const brand = {
  name: configuredName || "Vouch",
  wordmark: (configuredName || "Vouch").toUpperCase(),
  mark: (configuredMark || "V").slice(0, 3).toUpperCase(),
  tagline: "Put a deposit behind the plan",
  description: "Refundable attendance deposits for plans with friends, settled on Monad.",
} as const;

// Both the cart estimate and checkout use the first active method by default.
export function activeShippingMethods(config) {
  return (config?.shipping_methods || []).filter(method => method && method.is_active !== false);
}

export function shippingAmount(method, subtotal) {
  if (!method) return null;
  // Match shopFreeShippingEligible in PHP even when sums lose a fraction of a ban.
  const thresholdBani = Math.round(Number(method.free_above) * 100);
  if (thresholdBani > 0 && Math.round(subtotal * 100) >= thresholdBani) return 0;
  const cost = Number(method.cost);
  return Number.isFinite(cost) ? Math.max(0, cost) : 0;
}

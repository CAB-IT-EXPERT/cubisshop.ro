const dayMs = 86_400_000;
const shopDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bucharest" });

// Compare calendar dates, not elapsed hours. Delivery day is day zero.
export function returnTimeLeft(eligibility, now = new Date()) {
  const deadline = Date.parse(String(eligibility.deadline_at || "").slice(0, 10));
  const days = Number.isFinite(deadline)
    ? (deadline - Date.parse(shopDate.format(now))) / dayMs
    : eligibility.days_remaining;
  if (!Number.isInteger(days) || days < 0) return "";
  if (days === 0) return "Astăzi este ultima zi";
  return days === 1 ? "O zi rămasă" : `${days} zile rămase`;
}

export function previewReturnEligibility(now = new Date()) {
  const days = 14;
  const delivered = shopDate.format(now);
  const deadline = new Date(Date.parse(delivered) + days * dayMs).toISOString().slice(0, 10);
  return {
    eligible: true, policy_type: "b2c_withdrawal", initial_shipping_refundable: true,
    completed_at: `${delivered} 00:00:00`, deadline_at: `${deadline} 23:59:59`,
    return_window_days: days, days_remaining: days,
  };
}

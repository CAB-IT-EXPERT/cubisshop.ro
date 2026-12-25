import assert from "node:assert/strict";
import test from "node:test";
import { previewReturnEligibility, returnTimeLeft } from "../cubis-return-window.mjs";

test("the return preview offers 14 calendar days from delivery, including across clock changes", () => {
  for (const [delivery, deadline] of [
    ["2026-03-24", "2026-04-07"],
    ["2026-10-14", "2026-10-28"],
    ["2026-12-25", "2027-01-08"],
  ]) {
    const now = new Date(delivery + "T12:00:00Z");
    const window = previewReturnEligibility(now);
    assert.equal(window.deadline_at, deadline + " 23:59:59");
    assert.equal(window.return_window_days, 14);
    assert.equal(window.days_remaining, 14);
    assert.equal(returnTimeLeft(window, now), "14 zile rămase");
  }
});

test("the shop deadline takes priority over an inclusive count from the API", () => {
  const eligibility = { deadline_at: "2026-12-31 23:59:59", days_remaining: 15 };
  assert.equal(returnTimeLeft(eligibility, new Date("2026-12-16T22:00:00Z")), "14 zile rămase");
  assert.equal(returnTimeLeft(eligibility, new Date("2026-12-30T21:59:59Z")), "O zi rămasă");
  assert.equal(returnTimeLeft(eligibility, new Date("2026-12-30T22:00:00Z")), "Astăzi este ultima zi");
  assert.equal(returnTimeLeft(eligibility, new Date("2026-12-31T22:00:00Z")), "");
  assert.equal(returnTimeLeft({}), "");
});

import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { BYTES_PER_GB, HOURS_PER_MONTH } from "@workspace/db"

import { planStoragePeriodCharge } from "./storage-settle"
import { planOpenRouteUsageSync } from "./usage-sync-plan"

describe("storage period roll-up", () => {
  it("skips when the period was already posted", () => {
    const plan = planStoragePeriodCharge({
      at: new Date("2026-11-15T00:00:00Z"),
      windows: [{ sizeBytes: BYTES_PER_GB, startedAt: new Date("2026-11-01T00:00:00Z"), endedAt: null }],
      pricePerGbMonth: "1.0000",
      alreadyPosted: true,
    })
    assert.deepEqual(plan, { action: "skip", reason: "already_posted" })
  })

  it("posts a labeled test tariff amount from byte-hours", () => {
    const plan = planStoragePeriodCharge({
      at: new Date("2026-11-15T00:00:00Z"),
      windows: [
        {
          sizeBytes: BYTES_PER_GB,
          startedAt: new Date("2026-11-01T00:00:00Z"),
          endedAt: new Date("2026-12-01T00:00:00Z"),
        },
      ],
      pricePerGbMonth: "1.0000",
      priceId: "sprice_test_gb_month",
    })
    assert.equal(plan.action, "post")
    if (plan.action === "post") {
      assert.equal(plan.byteHours, BYTES_PER_GB * HOURS_PER_MONTH)
      assert.equal(plan.amountCredits, "1.0000")
      assert.equal(plan.priceId, "sprice_test_gb_month")
    }
  })
})

describe("OpenRoute usage sync hook", () => {
  it("does not call out when the key is missing", () => {
    const plan = planOpenRouteUsageSync({ hasApiKey: false })
    assert.equal(plan.status, "skipped")
    assert.equal(plan.reason, "missing_key")
  })

  it("still does not invent an unverified usage endpoint when a key exists", () => {
    const plan = planOpenRouteUsageSync({ hasApiKey: true })
    assert.equal(plan.status, "skipped")
    assert.equal(plan.reason, "unverified_endpoint")
  })
})

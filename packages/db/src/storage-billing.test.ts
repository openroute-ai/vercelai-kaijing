import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  BYTES_PER_GB,
  HOURS_PER_MONTH,
  buildMonthlyStatements,
  creditsForByteHours,
  overlapHours,
  sumByteHours,
  utcMonthPeriod,
} from "./storage-billing"

describe("storage billing helpers", () => {
  it("computes UTC calendar months and overlapping byte-hours", () => {
    const period = utcMonthPeriod(new Date("2026-11-15T12:00:00Z"))
    assert.equal(period.id, "2026-11")
    assert.equal(period.start.toISOString(), "2026-11-01T00:00:00.000Z")
    assert.equal(period.end.toISOString(), "2026-12-01T00:00:00.000Z")
    const hours = overlapHours(
      period.start,
      period.end,
      new Date("2026-10-31T00:00:00Z"),
      new Date("2026-11-02T00:00:00Z"),
    )
    assert.equal(hours, 24)
    const { byteHours, objectCount } = sumByteHours(
      [
        {
          sizeBytes: BYTES_PER_GB,
          startedAt: period.start,
          endedAt: new Date(period.start.getTime() + 3_600_000),
        },
      ],
      period.start,
      period.end,
    )
    assert.equal(objectCount, 1)
    assert.equal(byteHours, BYTES_PER_GB)
    assert.equal(creditsForByteHours(BYTES_PER_GB * HOURS_PER_MONTH, "1.0000"), "1.0000")
  })

  it("rolls ledger rows into monthly statements with generation vs storage", () => {
    const rows = [
      { createdAt: new Date("2026-11-02T00:00:00Z"), reason: "grant", delta: "80.0000" },
      { createdAt: new Date("2026-11-03T00:00:00Z"), reason: "hold", delta: "-40.0000", generationJobId: "j1" },
      { createdAt: new Date("2026-11-03T01:00:00Z"), reason: "capture", delta: "-40.0000", generationJobId: "j1" },
      { createdAt: new Date("2026-11-03T01:00:00Z"), reason: "release", delta: "40.0000", generationJobId: "j1" },
      { createdAt: new Date("2026-11-30T00:00:00Z"), reason: "storage_charge", delta: "-1.2500", storageLedgerId: "s1" },
      { createdAt: new Date("2026-12-01T00:00:00Z"), reason: "adjust", delta: "5.0000" },
    ]
    const statements = buildMonthlyStatements(rows)
    const nov = statements.find((item) => item.periodId === "2026-11")
    const dec = statements.find((item) => item.periodId === "2026-12")
    assert.ok(nov && dec)
    assert.equal(statements[0]?.periodId, "2026-12")
    assert.equal(nov.generationCapture, "-40.0000")
    assert.equal(nov.storageCharge, "-1.2500")
    assert.equal(nov.grants, "80.0000")
    assert.equal(dec.adjustments, "5.0000")
  })
})

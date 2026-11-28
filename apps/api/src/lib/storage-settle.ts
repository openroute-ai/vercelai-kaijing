import {
  BYTES_PER_GB,
  HOURS_PER_MONTH,
  creditsForByteHours,
  sumByteHours,
  utcMonthPeriod,
  type OccupancyWindow,
} from "@workspace/db"

export type StorageSettlePlan =
  | { action: "skip"; reason: "already_posted" | "zero_usage" }
  | {
      action: "post"
      periodId: string
      periodStart: Date
      periodEnd: Date
      byteHours: number
      objectCount: number
      amountCredits: string
      priceId: string | null
      pricePerGbMonth: string
    }

export function planStoragePeriodCharge(input: {
  at?: Date
  windows: OccupancyWindow[]
  pricePerGbMonth: string
  priceId?: string | null
  alreadyPosted?: boolean
}): StorageSettlePlan {
  const period = utcMonthPeriod(input.at ?? new Date())
  if (input.alreadyPosted) return { action: "skip", reason: "already_posted" }
  const { byteHours, objectCount } = sumByteHours(input.windows, period.start, period.end)
  const amountCredits = creditsForByteHours(byteHours, input.pricePerGbMonth)
  if (Number(amountCredits) === 0 || byteHours <= 0) {
    return { action: "skip", reason: "zero_usage" }
  }
  return {
    action: "post",
    periodId: period.id,
    periodStart: period.start,
    periodEnd: period.end,
    byteHours,
    objectCount,
    amountCredits,
    priceId: input.priceId ?? null,
    pricePerGbMonth: input.pricePerGbMonth,
  }
}

export { BYTES_PER_GB, HOURS_PER_MONTH }

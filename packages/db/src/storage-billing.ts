/** 存储计费纯函数：字节·小时与按月账单汇总。不编造正式单价。 */

export const BYTES_PER_GB = 1024 ** 3
/** 账期换算用 30 天，便于测试与对账。 */
export const HOURS_PER_MONTH = 24 * 30

export type OccupancyWindow = {
  sizeBytes: number
  startedAt: Date
  endedAt: Date | null
  userId?: string
  clientProjectId?: string | null
}

export type LedgerLike = {
  createdAt: Date
  reason: string
  delta: string
  note?: string | null
  generationJobId?: string | null
  storageLedgerId?: string | null
}

export function utcMonthPeriod(at: Date): { id: string; start: Date; end: Date } {
  const start = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1, 0, 0, 0, 0))
  const end = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1, 0, 0, 0, 0))
  const id = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`
  return { id, start, end }
}

export function overlapHours(
  periodStart: Date,
  periodEnd: Date,
  startedAt: Date,
  endedAt: Date | null,
): number {
  const windowEnd = endedAt ?? periodEnd
  const begin = startedAt > periodStart ? startedAt : periodStart
  const finish = windowEnd < periodEnd ? windowEnd : periodEnd
  if (finish <= begin) return 0
  return (finish.getTime() - begin.getTime()) / 3_600_000
}

export function byteHoursForWindow(
  window: OccupancyWindow,
  periodStart: Date,
  periodEnd: Date,
): number {
  if (!Number.isFinite(window.sizeBytes) || window.sizeBytes <= 0) return 0
  return window.sizeBytes * overlapHours(periodStart, periodEnd, window.startedAt, window.endedAt)
}

export function sumByteHours(
  windows: OccupancyWindow[],
  periodStart: Date,
  periodEnd: Date,
): { byteHours: number; objectCount: number } {
  let byteHours = 0
  let objectCount = 0
  for (const window of windows) {
    const hours = byteHoursForWindow(window, periodStart, periodEnd)
    if (hours <= 0) continue
    byteHours += hours
    objectCount += 1
  }
  return { byteHours, objectCount }
}

/** pricePerGbMonth 来自 storage_prices 测试行，不是正式单价。 */
export function creditsForByteHours(byteHours: number, pricePerGbMonth: string): string {
  const gbMonths = byteHours / BYTES_PER_GB / HOURS_PER_MONTH
  return (gbMonths * Number(pricePerGbMonth)).toFixed(4)
}

export type MonthlyStatement = {
  periodId: string
  periodStart: Date
  periodEnd: Date
  generationCapture: string
  storageCharge: string
  grants: string
  adjustments: string
  providerSync: string
  other: string
  net: string
  entries: number
}

function add(a: string, b: string): string {
  return (Number(a) + Number(b)).toFixed(4)
}

export function buildMonthlyStatements(rows: LedgerLike[]): MonthlyStatement[] {
  const map = new Map<string, MonthlyStatement>()
  for (const row of rows) {
    const period = utcMonthPeriod(row.createdAt)
    let stmt = map.get(period.id)
    if (!stmt) {
      stmt = {
        periodId: period.id,
        periodStart: period.start,
        periodEnd: period.end,
        generationCapture: "0.0000",
        storageCharge: "0.0000",
        grants: "0.0000",
        adjustments: "0.0000",
        providerSync: "0.0000",
        other: "0.0000",
        net: "0.0000",
        entries: 0,
      }
      map.set(period.id, stmt)
    }
    stmt.entries += 1
    stmt.net = add(stmt.net, row.delta)
    if (row.reason === "capture" || row.reason === "hold") {
      // hold 已体现在余额变动；capture 的 delta 通常为 0。账单按实际 delta 归类。
      stmt.generationCapture = add(stmt.generationCapture, row.delta)
    } else if (row.reason === "release") {
      stmt.generationCapture = add(stmt.generationCapture, row.delta)
    } else if (row.reason === "storage_charge") {
      stmt.storageCharge = add(stmt.storageCharge, row.delta)
    } else if (row.reason === "grant") {
      stmt.grants = add(stmt.grants, row.delta)
    } else if (row.reason === "adjust") {
      stmt.adjustments = add(stmt.adjustments, row.delta)
    } else if (row.reason === "provider_sync") {
      stmt.providerSync = add(stmt.providerSync, row.delta)
    } else {
      stmt.other = add(stmt.other, row.delta)
    }
  }
  return [...map.values()].sort((a, b) => (a.periodId < b.periodId ? 1 : -1))
}

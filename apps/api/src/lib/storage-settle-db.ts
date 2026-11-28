import { and, eq } from "drizzle-orm"
import {
  creditAccounts,
  creditLedger,
  mediaOccupancyWindows,
  storageLedger,
  storagePrices,
} from "@workspace/db"

import { addCredit } from "./credit-ledger"
import { db } from "./db"
import { planStoragePeriodCharge } from "./storage-settle"

/** 把一个账期的占用汇总进 storage_ledger，并滚动到 credit_ledger reason=storage_charge。不走生成预扣。 */
export async function settleUserStoragePeriod(userId: string, at = new Date()) {
  const prices = await db.select().from(storagePrices).orderBy(storagePrices.effectiveFrom)
  const price = prices[0]
  if (!price) {
    return { action: "skip" as const, reason: "missing_price" as const }
  }
  const existing = await db
    .select({ id: storageLedger.id })
    .from(storageLedger)
    .where(eq(storageLedger.userId, userId))
  const windows = await db
    .select({
      sizeBytes: mediaOccupancyWindows.sizeBytes,
      startedAt: mediaOccupancyWindows.startedAt,
      endedAt: mediaOccupancyWindows.endedAt,
    })
    .from(mediaOccupancyWindows)
    .where(eq(mediaOccupancyWindows.userId, userId))

  // alreadyPosted is decided after we know the period
  const probe = planStoragePeriodCharge({
    at,
    windows,
    pricePerGbMonth: price.amount,
    priceId: price.id,
  })
  if (probe.action === "skip") return probe

  const posted = existing.length
    ? await db
        .select({ id: storageLedger.id })
        .from(storageLedger)
        .where(and(eq(storageLedger.userId, userId), eq(storageLedger.periodStart, probe.periodStart)))
        .limit(1)
    : []
  const plan = planStoragePeriodCharge({
    at,
    windows,
    pricePerGbMonth: price.amount,
    priceId: price.id,
    alreadyPosted: Boolean(posted[0]),
  })
  if (plan.action === "skip") return plan

  return db.transaction(async (tx) => {
    const accounts = await tx
      .select()
      .from(creditAccounts)
      .where(eq(creditAccounts.userId, userId))
      .limit(1)
    if (!accounts[0]) {
      return { action: "skip" as const, reason: "missing_account" as const }
    }
    const debit = `-${plan.amountCredits}`
    const inserted = await tx
      .insert(storageLedger)
      .values({
        userId,
        accountId: accounts[0].id,
        periodStart: plan.periodStart,
        periodEnd: plan.periodEnd,
        byteHours: String(plan.byteHours),
        amountCredits: plan.amountCredits,
        priceId: plan.priceId,
        status: "posted",
      })
      .returning({ id: storageLedger.id })
    const ledger = await tx
      .insert(creditLedger)
      .values({
        accountId: accounts[0].id,
        userId,
        delta: debit,
        reason: "storage_charge",
        storageLedgerId: inserted[0]?.id,
        note: `测试资费出账 ${plan.periodId}（非正式单价）`,
      })
      .returning({ id: creditLedger.id })
    if (inserted[0] && ledger[0]) {
      await tx
        .update(storageLedger)
        .set({ creditLedgerId: ledger[0].id, status: "posted" })
        .where(eq(storageLedger.id, inserted[0].id))
    }
    await tx
      .update(creditAccounts)
      .set({ balance: addCredit(accounts[0].balance, debit), updatedAt: new Date() })
      .where(eq(creditAccounts.id, accounts[0].id))
    return { action: "post" as const, storageLedgerId: inserted[0]?.id, creditLedgerId: ledger[0]?.id, amountCredits: plan.amountCredits }
  })
}

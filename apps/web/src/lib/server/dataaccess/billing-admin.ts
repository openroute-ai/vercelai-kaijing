import { and, count, desc, eq, isNull, lt, sql } from 'drizzle-orm'
import {
  auditLogs,
  buildMonthlyStatements,
  creditAccounts,
  creditLedger,
  creditPrices,
  generationJobs,
  mediaObjects,
  mediaOccupancyWindows,
  storageLedger,
  storagePrices,
  storageUsageTotals,
  usageSyncCursors,
  usageSyncRuns,
} from '@workspace/db'
import { db } from '@/lib/db'
import { pageValues } from '@/lib/server/dataaccess/pagination'

export async function listCreditPrices() {
  return db.select().from(creditPrices).orderBy(creditPrices.kind, creditPrices.quality)
}

export async function listStoragePrices() {
  return db.select().from(storagePrices).orderBy(desc(storagePrices.effectiveFrom))
}

export async function updateCreditPrice(input: {
  id: string
  amount: string
  note?: string
  isTest?: boolean
}) {
  const updated = await db
    .update(creditPrices)
    .set({
      amount: input.amount,
      note: input.note,
      isTest: input.isTest ?? true,
      updatedAt: new Date(),
    })
    .where(eq(creditPrices.id, input.id))
    .returning({ id: creditPrices.id })
  return updated[0] ?? null
}

export async function updateStoragePrice(input: {
  id: string
  amount: string
  note?: string
  isTest?: boolean
}) {
  const updated = await db
    .update(storagePrices)
    .set({
      amount: input.amount,
      note: input.note,
      isTest: input.isTest ?? true,
      updatedAt: new Date(),
    })
    .where(eq(storagePrices.id, input.id))
    .returning({ id: storagePrices.id })
  return updated[0] ?? null
}

export async function adjustUserCredits(input: {
  userId: string
  delta: string
  note: string
  actorUserId: string
}) {
  const delta = Number(input.delta)
  if (!Number.isFinite(delta) || delta === 0) {
    throw new Error('调整额度必须是非零数字')
  }
  const amount = delta.toFixed(4)
  return db.transaction(async (tx) => {
    const accounts = await tx
      .select()
      .from(creditAccounts)
      .where(eq(creditAccounts.userId, input.userId))
      .limit(1)
    let account = accounts[0]
    if (!account) {
      const inserted = await tx
        .insert(creditAccounts)
        .values({ userId: input.userId, balance: '0.0000' })
        .returning()
      account = inserted[0]!
    }
    const next = (Number(account.balance) + delta).toFixed(4)
    await tx
      .update(creditAccounts)
      .set({ balance: next, updatedAt: new Date() })
      .where(eq(creditAccounts.id, account.id))
    const ledger = await tx
      .insert(creditLedger)
      .values({
        accountId: account.id,
        userId: input.userId,
        delta: amount,
        reason: 'adjust',
        note: input.note,
      })
      .returning({ id: creditLedger.id })
    await tx.insert(auditLogs).values({
      userId: input.actorUserId,
      action: 'credits.adjust',
      targetKind: 'credit_account',
      targetId: account.id,
      metadata: { targetUserId: input.userId, delta: amount, note: input.note },
    })
    return { accountId: account.id, balance: next, ledgerId: ledger[0]?.id }
  })
}

export async function listArrearsAccounts() {
  const items = await db
    .select({
      id: creditAccounts.id,
      userId: creditAccounts.userId,
      balance: creditAccounts.balance,
      updatedAt: creditAccounts.updatedAt,
    })
    .from(creditAccounts)
    .where(lt(sql<number>`(${creditAccounts.balance})::numeric`, 0))
    .orderBy(creditAccounts.balance)
  return { items }
}

export async function listStorageUsage(input: { page?: number; pageSize?: number; userId?: string }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const where = input.userId ? eq(storageUsageTotals.userId, input.userId) : undefined
  const totalRows = await db.select({ total: count() }).from(storageUsageTotals).where(where)
  const items = await db
    .select()
    .from(storageUsageTotals)
    .where(where)
    .orderBy(desc(storageUsageTotals.updatedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  return { items, total: Number(totalRows[0]?.total ?? 0), page, pageSize }
}

export async function listMediaObjects(input: { page?: number; pageSize?: number; userId?: string }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const where = input.userId
    ? and(eq(mediaObjects.userId, input.userId), isNull(mediaObjects.purgedAt))
    : isNull(mediaObjects.purgedAt)
  const totalRows = await db.select({ total: count() }).from(mediaObjects).where(where)
  const items = await db
    .select({
      id: mediaObjects.id,
      userId: mediaObjects.userId,
      kind: mediaObjects.kind,
      status: mediaObjects.status,
      sizeBytes: mediaObjects.sizeBytes,
      filename: mediaObjects.filename,
      bucket: mediaObjects.bucket,
      objectKey: mediaObjects.objectKey,
      uploadedAt: mediaObjects.uploadedAt,
      deletedAt: mediaObjects.deletedAt,
      purgedAt: mediaObjects.purgedAt,
      clientProjectId: mediaObjects.clientProjectId,
    })
    .from(mediaObjects)
    .where(where)
    .orderBy(desc(mediaObjects.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  return { items, total: Number(totalRows[0]?.total ?? 0), page, pageSize }
}

export async function listOccupancyWindows(input: { page?: number; pageSize?: number; userId?: string }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const where = input.userId ? eq(mediaOccupancyWindows.userId, input.userId) : undefined
  const totalRows = await db.select({ total: count() }).from(mediaOccupancyWindows).where(where)
  const items = await db
    .select()
    .from(mediaOccupancyWindows)
    .where(where)
    .orderBy(desc(mediaOccupancyWindows.startedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  return { items, total: Number(totalRows[0]?.total ?? 0), page, pageSize }
}

export async function listInvoices(input: { userId?: string; page?: number; pageSize?: number }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const where = input.userId ? eq(creditLedger.userId, input.userId) : undefined
  const rows = await db
    .select({
      userId: creditLedger.userId,
      createdAt: creditLedger.createdAt,
      reason: creditLedger.reason,
      delta: creditLedger.delta,
      generationJobId: creditLedger.generationJobId,
      storageLedgerId: creditLedger.storageLedgerId,
      note: creditLedger.note,
    })
    .from(creditLedger)
    .where(where)
    .orderBy(desc(creditLedger.createdAt))
    .limit(5000)
  const grouped = new Map<string, typeof rows>()
  for (const row of rows) {
    const list = grouped.get(row.userId) ?? []
    list.push(row)
    grouped.set(row.userId, list)
  }
  const items = [...grouped.entries()].flatMap(([userId, ledger]) =>
    buildMonthlyStatements(ledger).map((statement) => ({ userId, ...statement })),
  )
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize }
}

export async function listUsageSync(input: { page?: number; pageSize?: number }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const totalRows = await db.select({ total: count() }).from(usageSyncRuns)
  const items = await db
    .select()
    .from(usageSyncRuns)
    .orderBy(desc(usageSyncRuns.startedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const cursors = await db.select().from(usageSyncCursors)
  return { items, cursors, total: Number(totalRows[0]?.total ?? 0), page, pageSize }
}

export async function recordUsageSyncRun(input: { actorUserId: string }) {
  const startedAt = new Date()
  const inserted = await db
    .insert(usageSyncRuns)
    .values({
      startedAt,
      finishedAt: startedAt,
      status: 'skipped',
      fetchedCount: 0,
      errorMessage:
        '运营手动触发：未配置或未验证 OpenRoute 用量接口，本次没有发起外部请求。',
    })
    .returning()
  await db.insert(auditLogs).values({
    userId: input.actorUserId,
    action: 'usage_sync.trigger',
    targetKind: 'usage_sync_run',
    targetId: inserted[0]?.id,
    metadata: { status: 'skipped' },
  })
  return inserted[0]
}

export async function listAuditLogs(input: { page?: number; pageSize?: number; userId?: string }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const where = input.userId ? eq(auditLogs.userId, input.userId) : undefined
  const totalRows = await db.select({ total: count() }).from(auditLogs).where(where)
  const items = await db
    .select()
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  return { items, total: Number(totalRows[0]?.total ?? 0), page, pageSize }
}

export async function listDirectorJobs(input: { page?: number; pageSize?: number; userId?: string }) {
  const { page, pageSize } = pageValues(input.page, input.pageSize)
  const where = input.userId ? eq(generationJobs.userId, input.userId) : undefined
  const totalRows = await db.select({ total: count() }).from(generationJobs).where(where)
  const items = await db
    .select({
      id: generationJobs.id,
      userId: generationJobs.userId,
      kind: generationJobs.kind,
      status: generationJobs.status,
      provider: generationJobs.provider,
      creditCost: generationJobs.creditCost,
      errorMessage: generationJobs.errorMessage,
      createdAt: generationJobs.createdAt,
      finishedAt: generationJobs.finishedAt,
    })
    .from(generationJobs)
    .where(where)
    .orderBy(desc(generationJobs.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  return { items, total: Number(totalRows[0]?.total ?? 0), page, pageSize }
}


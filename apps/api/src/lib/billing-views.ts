import { and, desc, eq, isNull } from "drizzle-orm"
import {
  buildMonthlyStatements,
  creditAccounts,
  creditLedger,
  generationJobs,
  mediaObjects,
  mediaOccupancyWindows,
  storageLedger,
  storageUsageTotals,
} from "@workspace/db"

import { db } from "./db"

export async function loadUserBilling(userId: string) {
  const accounts = await db
    .select()
    .from(creditAccounts)
    .where(eq(creditAccounts.userId, userId))
    .limit(1)
  const account = accounts[0] ?? null
  const ledger = await db
    .select()
    .from(creditLedger)
    .where(eq(creditLedger.userId, userId))
    .orderBy(desc(creditLedger.createdAt))
    .limit(200)
  const statements = buildMonthlyStatements(ledger)
  const storageRows = await db
    .select()
    .from(storageLedger)
    .where(eq(storageLedger.userId, userId))
    .orderBy(desc(storageLedger.periodStart))
  const totals = await db
    .select()
    .from(storageUsageTotals)
    .where(eq(storageUsageTotals.userId, userId))
  const windows = await db
    .select({
      id: mediaOccupancyWindows.id,
      mediaObjectId: mediaOccupancyWindows.mediaObjectId,
      sizeBytes: mediaOccupancyWindows.sizeBytes,
      startedAt: mediaOccupancyWindows.startedAt,
      endedAt: mediaOccupancyWindows.endedAt,
      clientProjectId: mediaOccupancyWindows.clientProjectId,
    })
    .from(mediaOccupancyWindows)
    .where(eq(mediaOccupancyWindows.userId, userId))
    .orderBy(desc(mediaOccupancyWindows.startedAt))
    .limit(200)
  const liveBytes = windows
    .filter((row) => !row.endedAt)
    .reduce((sum, row) => sum + Number(row.sizeBytes ?? 0), 0)
  const balance = account?.balance ?? "0.0000"
  return {
    balance,
    arrears: Number(balance) < 0,
    ledger: ledger.map((row) => ({
      id: row.id,
      delta: row.delta,
      reason: row.reason,
      generationJobId: row.generationJobId,
      storageLedgerId: row.storageLedgerId,
      note: row.note,
      createdAt: row.createdAt,
    })),
    statements,
    storage: {
      liveBytes,
      occupancy: windows,
      periodTotals: totals,
      ledger: storageRows,
    },
  }
}

export async function loadUserJobs(userId: string, limit = 50) {
  const items = await db
    .select({
      id: generationJobs.id,
      kind: generationJobs.kind,
      status: generationJobs.status,
      provider: generationJobs.provider,
      creditCost: generationJobs.creditCost,
      errorMessage: generationJobs.errorMessage,
      createdAt: generationJobs.createdAt,
      finishedAt: generationJobs.finishedAt,
    })
    .from(generationJobs)
    .where(eq(generationJobs.userId, userId))
    .orderBy(desc(generationJobs.createdAt))
    .limit(limit)
  return { items }
}

export async function loadUserMedia(userId: string, limit = 50) {
  const items = await db
    .select({
      id: mediaObjects.id,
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
    .where(and(eq(mediaObjects.userId, userId), isNull(mediaObjects.purgedAt)))
    .orderBy(desc(mediaObjects.createdAt))
    .limit(limit)
  return { items }
}

export async function loadUserInvoice(userId: string, periodId: string) {
  const overview = await loadUserBilling(userId)
  const statement = overview.statements.find((item) => item.periodId === periodId)
  if (!statement) return null
  const entries = overview.ledger.filter((row) => {
    const stamp = row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt)
    return stamp >= statement.periodStart && stamp < statement.periodEnd
  })
  return { statement, entries, arrears: overview.arrears, balance: overview.balance }
}


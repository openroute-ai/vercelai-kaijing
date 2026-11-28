import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from './trpc'

const pageInput = z
  .object({
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(100).optional(),
    userId: z.string().min(1).optional(),
  })
  .optional()

async function admin() {
  return import('@/lib/server/dataaccess/billing-admin')
}

export const billingAdminRouter = createTRPCRouter({
  listCreditPrices: protectedProcedure.query(async () => (await admin()).listCreditPrices()),
  listStoragePrices: protectedProcedure.query(async () => (await admin()).listStoragePrices()),
  updateCreditPrice: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        amount: z.string().min(1),
        note: z.string().optional(),
        isTest: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => (await admin()).updateCreditPrice(input)),
  updateStoragePrice: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        amount: z.string().min(1),
        note: z.string().optional(),
        isTest: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => (await admin()).updateStoragePrice(input)),
  adjustCredits: protectedProcedure
    .input(
      z.object({
        userId: z.string().min(1),
        delta: z.string().min(1),
        note: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      (await admin()).adjustUserCredits({ ...input, actorUserId: ctx.user.id }),
    ),
  listArrears: protectedProcedure.query(async () => (await admin()).listArrearsAccounts()),
  listStorageUsage: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listStorageUsage(input ?? {}),
  ),
  listMediaObjects: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listMediaObjects(input ?? {}),
  ),
  listOccupancy: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listOccupancyWindows(input ?? {}),
  ),
  listInvoices: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listInvoices(input ?? {}),
  ),
  listJobs: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listDirectorJobs(input ?? {}),
  ),
  listUsageSync: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listUsageSync(input ?? {}),
  ),
  triggerUsageSync: protectedProcedure.mutation(async ({ ctx }) =>
    (await admin()).recordUsageSyncRun({ actorUserId: ctx.user.id }),
  ),
  listAuditLogs: protectedProcedure.input(pageInput).query(async ({ input }) =>
    (await admin()).listAuditLogs(input ?? {}),
  ),
})

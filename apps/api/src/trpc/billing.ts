import { z } from "zod"

import { userProcedure, router } from "./trpc"

export const billingRouter = router({
  overview: userProcedure.query(async ({ ctx }) => {
    const { loadUserBilling } = await import("../lib/billing-views")
    return loadUserBilling(ctx.user.id)
  }),
  invoices: userProcedure.query(async ({ ctx }) => {
    const { loadUserBilling } = await import("../lib/billing-views")
    const overview = await loadUserBilling(ctx.user.id)
    return { items: overview.statements, arrears: overview.arrears, balance: overview.balance }
  }),
  invoice: userProcedure
    .input(z.object({ periodId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const { loadUserInvoice } = await import("../lib/billing-views")
      const detail = await loadUserInvoice(ctx.user.id, input.periodId)
      if (!detail) {
        return { found: false as const, periodId: input.periodId }
      }
      return { found: true as const, ...detail }
    }),
  jobs: userProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const { loadUserJobs } = await import("../lib/billing-views")
      return loadUserJobs(ctx.user.id, input?.limit ?? 50)
    }),
  media: userProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const { loadUserMedia } = await import("../lib/billing-views")
      return loadUserMedia(ctx.user.id, input?.limit ?? 50)
    }),
})

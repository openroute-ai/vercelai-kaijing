import { TRPCError, initTRPC } from "@trpc/server"

import type { TrpcContext } from "./context"

const t = initTRPC.context<TrpcContext>().create()

export const router = t.router
export const publicProcedure = t.procedure
export const userProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录开镜账户。" })
  }
  if (ctx.user.banned) {
    throw new TRPCError({ code: "FORBIDDEN", message: "该账户已被停用。" })
  }
  return next({ ctx: { ...ctx, user: ctx.user } })
})

import { billingRouter } from "./billing"
import { router } from "./trpc"

export const appRouter = router({
  billing: billingRouter,
})

export type AppRouter = typeof appRouter

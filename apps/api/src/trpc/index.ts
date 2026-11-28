import { fetchRequestHandler } from "@trpc/server/adapters/fetch"

import { createTrpcContext } from "./context"
import { appRouter } from "./router"

export { appRouter, type AppRouter } from "./router"
export { createTrpcContext } from "./context"

export function handleTrpcRequest(req: Request) {
  return fetchRequestHandler({
    endpoint: "/trpc",
    req,
    router: appRouter,
    createContext: () => createTrpcContext(req),
  })
}

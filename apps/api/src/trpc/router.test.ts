import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { TRPCError } from "@trpc/server"

import { appRouter } from "./router"

describe("thin-cloud billing tRPC", () => {
  it("rejects anonymous callers on billing procedures", async () => {
    const caller = appRouter.createCaller({ user: null })
    await assert.rejects(() => caller.billing.overview(), (error: unknown) => {
      assert.ok(error instanceof TRPCError)
      assert.equal(error.code, "UNAUTHORIZED")
      return true
    })
    await assert.rejects(() => caller.billing.invoices(), (error: unknown) => {
      assert.ok(error instanceof TRPCError)
      assert.equal(error.code, "UNAUTHORIZED")
      return true
    })
  })

  it("rejects banned accounts", async () => {
    const caller = appRouter.createCaller({
      user: { id: "u1", email: "a@b.c", name: "A", banned: true },
    })
    await assert.rejects(() => caller.billing.jobs(), (error: unknown) => {
      assert.ok(error instanceof TRPCError)
      assert.equal(error.code, "FORBIDDEN")
      return true
    })
  })
})

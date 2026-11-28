import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { billingAdminRouter } from './routers/billingAdmin'
import { router } from './routers/trpc'

const isolated = router({ billingAdmin: billingAdminRouter })

describe('ops billingAdmin tRPC', () => {
  it('rejects callers without a platform admin session', async () => {
    const caller = isolated.createCaller({ user: null, isPlatformAdmin: false })
    await assert.rejects(() => caller.billingAdmin.listInvoices(), (error: unknown) => {
      assert.ok(error instanceof Error)
      assert.match(error.message, /Unauthorized|Forbidden/)
      return true
    })
    const userOnly = isolated.createCaller({ user: { id: 'u1' }, isPlatformAdmin: false })
    await assert.rejects(() => userOnly.billingAdmin.listAuditLogs(), (error: unknown) => {
      assert.ok(error instanceof Error)
      assert.match(error.message, /Forbidden/)
      return true
    })
  })
})

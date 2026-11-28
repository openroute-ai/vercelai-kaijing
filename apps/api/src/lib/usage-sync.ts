import { usageSyncRuns } from "@workspace/db"
import { createId } from "@paralleldrive/cuid2"

import { db } from "./db"
import { env } from "./env"
import { planOpenRouteUsageSync } from "./usage-sync-plan"

export { planOpenRouteUsageSync, type UsageSyncPlan } from "./usage-sync-plan"

export async function runOpenRouteUsageSync() {
  const plan = planOpenRouteUsageSync({ hasApiKey: Boolean(env.OPENROUTE_API_KEY) })
  const id = createId()
  const startedAt = new Date()
  await db.insert(usageSyncRuns).values({
    id,
    startedAt,
    finishedAt: startedAt,
    status: plan.status,
    fetchedCount: 0,
    errorMessage: `${plan.reason}: ${plan.message}`,
  })
  return { id, ...plan }
}

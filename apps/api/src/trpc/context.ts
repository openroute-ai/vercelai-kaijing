import type { CloudUser } from "../lib/cloud-user"
import { getCloudUser } from "../lib/cloud-user"

export type TrpcContext = {
  user: CloudUser | null
}

export async function createTrpcContext(req: Request): Promise<TrpcContext> {
  const user = await getCloudUser(req.headers)
  return { user }
}

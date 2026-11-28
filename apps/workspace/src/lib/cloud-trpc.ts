/** 工作台调用薄云 apps/api tRPC（/cloud-api/trpc，cookie 会话）。 */

export async function cloudTrpcQuery<T>(procedure: string, input?: unknown): Promise<T> {
  const response = await fetch(`/cloud-api/trpc/${procedure}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ json: input ?? null }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; json?: { message?: string } }
    result?: { data?: { json?: T } | T }
  };
  if (!response.ok || payload.error) {
    const message =
      payload.error?.json?.message ||
      payload.error?.message ||
      `tRPC 请求失败（${response.status}）`;
    throw new Error(message);
  }
  const data = payload.result?.data;
  if (data && typeof data === 'object' && 'json' in data) {
    return (data as { json: T }).json;
  }
  return data as T;
}

export type BillingLedgerRow = {
  id: string
  delta: string
  reason: string
  generationJobId?: string | null
  storageLedgerId?: string | null
  note?: string | null
  createdAt: string | Date
};

export type BillingStatement = {
  periodId: string
  periodStart: string | Date
  periodEnd: string | Date
  generationCapture: string
  storageCharge: string
  grants: string
  adjustments: string
  providerSync: string
  other: string
  net: string
  entries: number
};

export type BillingOverview = {
  balance: string
  arrears: boolean
  ledger: BillingLedgerRow[]
  statements: BillingStatement[]
  storage: {
    liveBytes: number
    occupancy: Array<{
      id: string
      mediaObjectId: string
      sizeBytes: number
      startedAt: string | Date
      endedAt: string | Date | null
      clientProjectId?: string | null
    }>
    periodTotals: Array<{
      periodStart: string | Date
      byteHours: string
      objectCount: number
      clientProjectId: string
    }>
    ledger: Array<{
      id: string
      periodStart: string | Date
      amountCredits: string
      byteHours: string
      status: string
    }>
  }
};

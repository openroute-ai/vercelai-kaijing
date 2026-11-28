'use client'

import { trpc } from '@/lib/trpc/client'
import { formatOpsTime } from '@/lib/console/format-time'
import { Button } from '@workspace/ui/components/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@workspace/ui/components/table'

export default function UsageSyncPage() {
  const runs = trpc.billingAdmin.listUsageSync.useQuery({ page: 1, pageSize: 20 })
  const trigger = trpc.billingAdmin.triggerUsageSync.useMutation({
    onSuccess: () => void runs.refetch(),
  })

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium">OpenRoute 用量同步</h2>
          <p className="text-muted-foreground text-sm">
            没有已验证的用量接口时，触发只会记下跳过状态，不会拿密钥去猜路径。
          </p>
        </div>
        <Button size="sm" onClick={() => trigger.mutate()} disabled={trigger.isPending}>
          {trigger.isPending ? '记录中…' : '触发同步检查'}
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>开始</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>条数</TableHead>
            <TableHead>说明</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.data?.items.length ? (
            runs.data.items.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{formatOpsTime(row.startedAt)}</TableCell>
                <TableCell>{row.status}</TableCell>
                <TableCell>{row.fetchedCount}</TableCell>
                <TableCell className="text-muted-foreground text-xs">{row.errorMessage}</TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={4} className="text-muted-foreground">
                {runs.error?.message ?? '还没有同步记录。'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

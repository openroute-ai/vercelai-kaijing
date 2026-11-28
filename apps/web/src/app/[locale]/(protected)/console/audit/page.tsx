'use client'

import { trpc } from '@/lib/trpc/client'
import { formatOpsTime } from '@/lib/console/format-time'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@workspace/ui/components/table'

export default function AuditPage() {
  const logs = trpc.billingAdmin.listAuditLogs.useQuery({ page: 1, pageSize: 50 })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-medium">审计日志</h2>
        <p className="text-muted-foreground text-sm">运营对积分、资费和用量同步的操作记录。</p>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>时间</TableHead>
            <TableHead>操作</TableHead>
            <TableHead>对象</TableHead>
            <TableHead>操作者</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.data?.items.length ? (
            logs.data.items.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{formatOpsTime(row.createdAt)}</TableCell>
                <TableCell>{row.action}</TableCell>
                <TableCell>
                  {row.targetKind ?? '—'} {row.targetId ?? ''}
                </TableCell>
                <TableCell className="font-mono text-xs">{row.userId ?? '—'}</TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={4} className="text-muted-foreground">
                {logs.error?.message ?? '还没有审计记录。'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

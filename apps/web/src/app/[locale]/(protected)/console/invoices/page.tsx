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

export default function InvoicesAdminPage() {
  const invoices = trpc.billingAdmin.listInvoices.useQuery({ page: 1, pageSize: 50 })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-medium">账单</h2>
        <p className="text-muted-foreground text-sm">
          按 UTC 自然月从积分流水汇总，包含生成扣费与存储出账。不是支付通道单据。
        </p>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>周期</TableHead>
            <TableHead>用户</TableHead>
            <TableHead>生成</TableHead>
            <TableHead>存储</TableHead>
            <TableHead>礼包 / 调整</TableHead>
            <TableHead>净变动</TableHead>
            <TableHead>起始</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.data?.items.length ? (
            invoices.data.items.map((row) => (
              <TableRow key={`${row.userId}-${row.periodId}`}>
                <TableCell>{row.periodId}</TableCell>
                <TableCell className="font-mono text-xs">{row.userId}</TableCell>
                <TableCell>{row.generationCapture}</TableCell>
                <TableCell>{row.storageCharge}</TableCell>
                <TableCell>
                  {row.grants} / {row.adjustments}
                </TableCell>
                <TableCell>{row.net}</TableCell>
                <TableCell>{formatOpsTime(row.periodStart)}</TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground">
                {invoices.error?.message ?? '还没有可汇总的账单。'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

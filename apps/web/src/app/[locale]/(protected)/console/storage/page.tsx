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

export default function StorageAdminPage() {
  const usage = trpc.billingAdmin.listStorageUsage.useQuery({ page: 1, pageSize: 20 })
  const media = trpc.billingAdmin.listMediaObjects.useQuery({ page: 1, pageSize: 20 })
  const occupancy = trpc.billingAdmin.listOccupancy.useQuery({ page: 1, pageSize: 20 })
  const arrears = trpc.billingAdmin.listArrears.useQuery()

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-medium">存储用量</h2>
        <p className="text-muted-foreground text-sm">
          只统计实际上传到对象存储的媒体。软删除在硬清除前仍计入占用。欠费不会自动删文件。
        </p>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">欠费账户（{arrears.data?.items.length ?? '…'}）</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>用户</TableHead>
              <TableHead>余额</TableHead>
              <TableHead>更新时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {arrears.data?.items.length ? (
              arrears.data.items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs">{row.userId}</TableCell>
                  <TableCell>{row.balance}</TableCell>
                  <TableCell>{formatOpsTime(row.updatedAt)}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground">
                  {arrears.error?.message ?? '当前没有欠费账户。'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">周期用量（{usage.data?.total ?? '…'}）</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>用户</TableHead>
              <TableHead>项目</TableHead>
              <TableHead>周期起</TableHead>
              <TableHead>字节·小时</TableHead>
              <TableHead>对象数</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usage.data?.items.length ? (
              usage.data.items.map((row) => (
                <TableRow key={`${row.userId}-${row.clientProjectId}-${String(row.periodStart)}`}>
                  <TableCell className="font-mono text-xs">{row.userId}</TableCell>
                  <TableCell className="font-mono text-xs">{row.clientProjectId || '—'}</TableCell>
                  <TableCell>{formatOpsTime(row.periodStart)}</TableCell>
                  <TableCell>{row.byteHours}</TableCell>
                  <TableCell>{row.objectCount}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {usage.error?.message ?? '还没有存储用量快照。'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">媒体对象（{media.data?.total ?? '…'}）</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>文件</TableHead>
              <TableHead>用户</TableHead>
              <TableHead>大小</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>上传时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {media.data?.items.length ? (
              media.data.items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.filename || row.objectKey || row.id}</TableCell>
                  <TableCell className="font-mono text-xs">{row.userId}</TableCell>
                  <TableCell>{row.sizeBytes ?? '—'}</TableCell>
                  <TableCell>
                    {row.status}
                    {row.deletedAt ? '（已软删）' : ''}
                  </TableCell>
                  <TableCell>{formatOpsTime(row.uploadedAt)}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {media.error?.message ?? '还没有云端媒体对象。'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">占用窗口（{occupancy.data?.total ?? '…'}）</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>用户</TableHead>
              <TableHead>大小</TableHead>
              <TableHead>开始</TableHead>
              <TableHead>结束</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {occupancy.data?.items.length ? (
              occupancy.data.items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs">{row.userId}</TableCell>
                  <TableCell>{row.sizeBytes}</TableCell>
                  <TableCell>{formatOpsTime(row.startedAt)}</TableCell>
                  <TableCell>{row.endedAt ? formatOpsTime(row.endedAt) : '占用中'}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  {occupancy.error?.message ?? '还没有占用窗口。'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  )
}

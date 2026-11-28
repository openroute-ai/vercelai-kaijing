'use client'

import { useState } from 'react'
import { trpc } from '@/lib/trpc/client'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@workspace/ui/components/table'

export default function PricesPage() {
  const creditPrices = trpc.billingAdmin.listCreditPrices.useQuery()
  const storagePrices = trpc.billingAdmin.listStoragePrices.useQuery()
  const updateCredit = trpc.billingAdmin.updateCreditPrice.useMutation({
    onSuccess: () => void creditPrices.refetch(),
  })
  const updateStorage = trpc.billingAdmin.updateStoragePrice.useMutation({
    onSuccess: () => void storagePrices.refetch(),
  })
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-medium">测试资费</h2>
        <p className="text-muted-foreground text-sm">
          这些是联调用的测试标价，不是正式定价。修改后只影响后续新任务与存储出账。
        </p>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">生成积分（credit_prices）</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>类型</TableHead>
              <TableHead>品质</TableHead>
              <TableHead>测试标价</TableHead>
              <TableHead>说明</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {creditPrices.data?.length ? (
              creditPrices.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.kind}</TableCell>
                  <TableCell>{row.quality}</TableCell>
                  <TableCell>
                    <Input
                      className="h-8 w-28"
                      defaultValue={row.amount}
                      onChange={(event) =>
                        setDrafts((current) => ({ ...current, [row.id]: event.target.value }))
                      }
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{row.note}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateCredit.mutate({
                          id: row.id,
                          amount: drafts[row.id] ?? row.amount,
                          isTest: true,
                          note: row.note ?? undefined,
                        })
                      }
                    >
                      保存
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {creditPrices.error?.message ?? '还没有测试标价。请先运行数据库迁移。'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">存储资费（storage_prices）</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>度量</TableHead>
              <TableHead>测试单价</TableHead>
              <TableHead>说明</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {storagePrices.data?.length ? (
              storagePrices.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.metric}</TableCell>
                  <TableCell>
                    <Input
                      className="h-8 w-28"
                      defaultValue={row.amount}
                      onChange={(event) =>
                        setDrafts((current) => ({ ...current, [row.id]: event.target.value }))
                      }
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{row.note}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateStorage.mutate({
                          id: row.id,
                          amount: drafts[row.id] ?? row.amount,
                          isTest: true,
                          note: row.note ?? undefined,
                        })
                      }
                    >
                      保存
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  {storagePrices.error?.message ?? '还没有存储测试资费。'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  )
}

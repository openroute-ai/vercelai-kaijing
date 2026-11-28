import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';

import { KaijingAuthForm } from '@/components/kaijing/auth-form';
import { BeatApiProductShell } from '@/components/marketing/beatapi-product-shell';
import { getLocale } from '@/core/workspace-lib/shims/next-intl-server';
import {
  cloudTrpcQuery,
  type BillingOverview,
  type BillingStatement,
} from '@/lib/cloud-trpc';
import {
  fetchCloudSession,
  formatCredits,
  requestCloud,
  type KaijingPlan,
  type KaijingSession,
} from '@/lib/kaijing-session';

export const Route = createFileRoute('/cloud-account')({
  loader: () => ({ locale: getLocale() }),
  component: CloudAccountPage,
});

type AccountTab = 'account' | 'billing' | 'invoices';

function formatWhen(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 2)} ${units[unit]}`;
}

function CloudAccountPage() {
  const { locale } = Route.useLoaderData();
  const [session, setSession] = useState<KaijingSession | null>(null);
  const [status, setStatus] = useState('');
  const [offline, setOffline] = useState(false);
  const [plans, setPlans] = useState<KaijingPlan[]>([]);
  const [tab, setTab] = useState<AccountTab>('account');
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  const [billingError, setBillingError] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);

  async function refresh() {
    const result = await fetchCloudSession();
    setOffline(result.offline);
    setSession(result.session);
    if (result.session?.plans) setPlans(result.session.plans);
    else {
      try {
        const catalog = await requestCloud<{ plans?: KaijingPlan[] }>(
          '/cloud-api/api/v1/cloud/credits/plans'
        );
        if (catalog.plans) setPlans(catalog.plans);
      } catch {
        /* plans stay empty when offline */
      }
    }
    if (result.offline) setStatus('暂时连不上云端，本机项目还在。');
    else setStatus(result.session ? '已登录开镜账户' : '尚未登录');
    if (result.session) {
      try {
        const overview = await cloudTrpcQuery<BillingOverview>('billing.overview');
        setBilling(overview);
        setBillingError('');
      } catch (error) {
        setBilling(null);
        setBillingError(error instanceof Error ? error.message : '无法读取计费数据');
      }
    } else {
      setBilling(null);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function logout() {
    await requestCloud('/cloud-api/api/v1/cloud/logout', {});
    setSession(null);
    setBilling(null);
    setStatus('已退出。本机项目还在这台电脑上。');
  }

  async function checkout(planId: string) {
    setStatus('正在创建充值意向…');
    try {
      const data = await requestCloud<{ message: string; session?: KaijingSession }>(
        '/cloud-api/api/v1/cloud/credits/checkout',
        { planId }
      );
      if (data.session) setSession(data.session);
      setStatus(data.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '失败');
    }
  }

  const balance = session ? Number(session.balance) : 0;
  const insufficient = Boolean(session) && balance <= 0;
  const invoice = useMemo(() => {
    if (!billing || !selectedPeriod) return null;
    return billing.statements.find((item) => item.periodId === selectedPeriod) ?? null;
  }, [billing, selectedPeriod]);

  return (
    <BeatApiProductShell active="account" locale={locale}>
      <main className="mx-auto flex min-h-[70vh] max-w-3xl flex-col gap-6 px-6 pb-16 pt-16">
        <h1 className="text-3xl font-semibold">云端账户</h1>
        <p className="text-sm leading-6 text-white/70">
          用这个账户登录开镜。它和平台运营后台不是同一个登录。生成默认走平台网关，不必填写各家密钥。
        </p>

        {!session ? (
          <div className="rounded-[20px] border border-white/10 bg-white/[0.03] p-5">
            <KaijingAuthForm status={status} setStatus={setStatus} onSuccess={setSession} />
            <button className="mt-4 text-sm text-white/60" type="button" onClick={() => void refresh()}>
              刷新会话
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['account', '账户'],
                  ['billing', '计费查看'],
                  ['invoices', '账单'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`rounded-full border px-3 py-1.5 text-sm ${
                    tab === id ? 'border-white/40 bg-white/10' : 'border-white/15 text-white/65'
                  }`}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'account' ? (
              <section className="rounded-[20px] border border-white/10 bg-white/[0.03] p-5 text-sm">
                <p className="text-base font-medium">
                  {session.user.name} · {session.user.email}
                </p>
                <p className="mt-3 text-2xl font-semibold">
                  积分余额 {formatCredits(session.balance)}
                </p>
                {session.welcomeGrant ? (
                  <p className="mt-3 leading-6 text-white/70">{session.welcomeGrant.note}</p>
                ) : null}
                {insufficient ? (
                  <p className="mt-3 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-amber-100">
                    积分不足。你仍可以在本机写剧本和分镜，但生成需要先选择套餐。支付通道尚未开通，下单只会留下待支付占位。
                  </p>
                ) : (
                  <p className="mt-3 leading-6 text-white/60">
                    余额来自新用户礼包或以后的充值。现在仍可在本机写剧本和分镜。
                  </p>
                )}
                {billing?.arrears ? (
                  <p className="mt-3 rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-rose-100">
                    账户已记欠费。媒体不会因此被自动删除，但新的平台生成可能会被拒绝，直到余额恢复。
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    className="rounded-md border border-white/20 px-3 py-2"
                    type="button"
                    onClick={() => void logout()}
                  >
                    退出
                  </button>
                  <button className="text-white/60" type="button" onClick={() => void refresh()}>
                    刷新会话
                  </button>
                </div>
              </section>
            ) : null}

            {tab === 'billing' ? (
              <BillingPanel overview={billing} error={billingError} onRetry={() => void refresh()} />
            ) : null}

            {tab === 'invoices' ? (
              <InvoicesPanel
                statements={billing?.statements ?? []}
                error={billingError}
                selected={invoice}
                selectedPeriod={selectedPeriod}
                onSelect={setSelectedPeriod}
                ledger={billing?.ledger ?? []}
              />
            ) : null}
          </>
        )}

        <section className="rounded-[20px] border border-white/10 p-5">
          <h2 className="text-lg font-semibold">充值与套餐</h2>
          <p className="mt-2 text-sm leading-6 text-white/65">
            支付尚未开通。选择套餐会记下一条待支付意向，不会扣款，也不会增加积分。
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.id} className="rounded-xl border border-white/10 p-4">
                <p className="font-medium">{plan.name}</p>
                <p className="mt-1 text-sm text-white/70">{formatCredits(plan.credits)} 积分</p>
                <p className="mt-1 text-xs text-white/45">{plan.priceLabel}</p>
                <p className="mt-2 text-xs leading-5 text-white/55">{plan.description}</p>
                <button
                  className="mt-3 w-full rounded-md border border-white/20 px-3 py-1.5 text-sm disabled:opacity-40"
                  type="button"
                  disabled={!session}
                  onClick={() => void checkout(plan.id)}
                >
                  {session ? '选择套餐' : '登录后可下单'}
                </button>
              </div>
            ))}
            {!session ? (
              <p className="sm:col-span-3 text-sm text-white/55">
                登录后可以看到套餐，并把待支付意向记在账户里。
              </p>
            ) : null}
          </div>
        </section>
        {offline || status ? <p className="text-sm text-white/70">{status}</p> : null}
      </main>
    </BeatApiProductShell>
  );
}

function BillingPanel({
  overview,
  error,
  onRetry,
}: {
  overview: BillingOverview | null
  error: string
  onRetry: () => void
}) {
  if (error) {
    return (
      <section className="rounded-[20px] border border-white/10 p-5 text-sm text-white/70">
        <p>{error}</p>
        <button className="mt-3 underline" type="button" onClick={onRetry}>
          重试
        </button>
      </section>
    );
  }
  if (!overview) {
    return <p className="text-sm text-white/60">正在通过 tRPC 读取计费数据…</p>;
  }
  const generation = overview.ledger
    .filter((row) => row.reason === 'capture' || row.reason === 'hold' || row.reason === 'release')
    .reduce((sum, row) => sum + Number(row.delta), 0);
  const storage = overview.ledger
    .filter((row) => row.reason === 'storage_charge')
    .reduce((sum, row) => sum + Number(row.delta), 0);
  return (
    <section className="space-y-4 rounded-[20px] border border-white/10 bg-white/[0.03] p-5 text-sm">
      <div>
        <h2 className="text-lg font-semibold">计费查看</h2>
        <p className="mt-1 text-white/60">余额、生成扣费、存储占用和流水均来自薄云 tRPC。</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="积分余额" value={formatCredits(overview.balance)} note={overview.arrears ? '已记欠费' : '正常'} />
        <Stat label="生成相关流水" value={formatCredits(generation)} note="含预扣、结算与释放" />
        <Stat label="存储扣费" value={formatCredits(storage)} note={`当前占用 ${formatBytes(overview.storage.liveBytes)}`} />
      </div>
      <div>
        <h3 className="font-medium">存储占用窗口</h3>
        {overview.storage.occupancy.length ? (
          <ul className="mt-2 space-y-1 text-xs text-white/70">
            {overview.storage.occupancy.map((row) => (
              <li key={row.id}>
                {formatBytes(row.sizeBytes)} · {formatWhen(row.startedAt)}
                {row.endedAt ? ` 至 ${formatWhen(row.endedAt)}` : '（仍在占用）'}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-white/55">还没有实际上传到对象存储的文件，因此没有存储计费。</p>
        )}
      </div>
      <div>
        <h3 className="font-medium">积分流水</h3>
        {overview.ledger.length ? (
          <ul className="mt-2 space-y-1 text-xs text-white/70">
            {overview.ledger.map((row) => (
              <li key={row.id}>
                {formatWhen(row.createdAt)} · {row.reason} · {row.delta}
                {row.note ? ` · ${row.note}` : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-white/55">还没有流水。</p>
        )}
      </div>
    </section>
  );
}

function InvoicesPanel({
  statements,
  error,
  selected,
  selectedPeriod,
  onSelect,
  ledger,
}: {
  statements: BillingStatement[]
  error: string
  selected: BillingStatement | null
  selectedPeriod: string | null
  onSelect: (periodId: string) => void
  ledger: BillingOverview['ledger']
}) {
  if (error) return <p className="text-sm text-white/70">{error}</p>;
  return (
    <section className="space-y-4 rounded-[20px] border border-white/10 bg-white/[0.03] p-5 text-sm">
      <div>
        <h2 className="text-lg font-semibold">账单</h2>
        <p className="mt-1 text-white/60">
          按 UTC 自然月从积分流水汇总，不是支付单据。本阶段没有支付通道结账。
        </p>
      </div>
      {statements.length ? (
        <ul className="space-y-2">
          {statements.map((item) => (
            <li key={item.periodId}>
              <button
                type="button"
                className={`w-full rounded-xl border px-3 py-2 text-left ${
                  selectedPeriod === item.periodId ? 'border-white/40 bg-white/10' : 'border-white/10'
                }`}
                onClick={() => onSelect(item.periodId)}
              >
                <span className="font-medium">{item.periodId}</span>
                <span className="ml-3 text-white/65">净变动 {item.net}</span>
                <span className="ml-3 text-white/45">生成 {item.generationCapture} · 存储 {item.storageCharge}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-white/55">还没有可汇总的账单周期。</p>
      )}
      {selected ? (
        <div className="rounded-xl border border-white/10 p-4 text-xs leading-6 text-white/70">
          <p className="text-sm font-medium text-white">账单明细 {selected.periodId}</p>
          <p>
            周期 {formatWhen(selected.periodStart)} 至 {formatWhen(selected.periodEnd)}（UTC 月界）
          </p>
          <p>礼包 {selected.grants} · 调整 {selected.adjustments} · 生成 {selected.generationCapture} · 存储 {selected.storageCharge} · 净 {selected.net}</p>
          <ul className="mt-2 space-y-1">
            {ledger
              .filter((row) => {
                const stamp = new Date(row.createdAt);
                return stamp >= new Date(selected.periodStart) && stamp < new Date(selected.periodEnd);
              })
              .map((row) => (
                <li key={row.id}>
                  {formatWhen(row.createdAt)} · {row.reason} · {row.delta}
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-white/10 p-3">
      <p className="text-xs text-white/45">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
      <p className="mt-1 text-xs text-white/50">{note}</p>
    </div>
  );
}

export type UsageSyncPlan =
  | { status: "skipped"; reason: "missing_key"; message: string }
  | { status: "skipped"; reason: "unverified_endpoint"; message: string }

export function planOpenRouteUsageSync(input: { hasApiKey: boolean }): UsageSyncPlan {
  if (!input.hasApiKey) {
    return {
      status: "skipped",
      reason: "missing_key",
      message: "未配置 OPENROUTE_API_KEY，本次不同步用量，也没有对外请求。",
    }
  }
  return {
    status: "skipped",
    reason: "unverified_endpoint",
    message:
      "已检测到网关密钥，但仓库里没有已验证的 OpenRoute 用量拉取接口。本次只记运行状态，不会用猜测的路径去调用真实密钥。",
  }
}

import type { ChannelAccountSnapshot, ChannelStatusIssue } from "openclaw/plugin-sdk";

type FeishuAccountStatus = {
  accountId?: unknown;
  enabled?: unknown;
  configured?: unknown;
  running?: unknown;
  mode?: unknown;
  lastError?: unknown;
  verificationToken?: unknown;
  encryptKey?: unknown;
};

function asString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function readStatus(snapshot: ChannelAccountSnapshot): FeishuAccountStatus | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  return {
    accountId: (snapshot as any).accountId,
    enabled: (snapshot as any).enabled,
    configured: (snapshot as any).configured,
    running: (snapshot as any).running,
    mode: (snapshot as any).mode,
    lastError: (snapshot as any).lastError,
    verificationToken: (snapshot as any).verificationToken,
    encryptKey: (snapshot as any).encryptKey,
  };
}

export function collectFeishuStatusIssues(
  accounts: ChannelAccountSnapshot[],
): ChannelStatusIssue[] {
  const issues: ChannelStatusIssue[] = [];
  for (const entry of accounts) {
    const status = readStatus(entry);
    if (!status) continue;
    const accountId = asString(status.accountId) ?? "default";
    const enabled = status.enabled !== false;
    if (!enabled) continue;
    const configured = status.configured === true;
    const running = status.running === true;
    const lastError = asString(status.lastError);
    const mode = asString(status.mode) ?? "ws";

    if (!configured) {
      issues.push({
        channel: "feishu",
        accountId,
        kind: "config",
        message: "Not configured (missing appId/appSecret).",
        fix: "Set channels.feishu.appId + channels.feishu.appSecret.",
      });
      continue;
    }

    if (mode === "webhook") {
      const token = asString(status.verificationToken);
      if (!token) {
        issues.push({
          channel: "feishu",
          accountId,
          kind: "config",
          message: "Webhook mode requires verificationToken.",
          fix: "Set channels.feishu.verificationToken and update webhook URL in Feishu console.",
        });
      }
    }

    if (running && lastError) {
      issues.push({
        channel: "feishu",
        accountId,
        kind: "runtime",
        message: `Channel error: ${lastError}`,
        fix: "Check gateway logs for details and verify Feishu credentials/webhook.",
      });
    }
  }
  return issues;
}

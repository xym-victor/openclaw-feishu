import {
  buildChannelConfigSchema,
  DEFAULT_ACCOUNT_ID,
  formatPairingApproveHint,
  getChatChannelMeta,
  normalizeAccountId,
} from "openclaw/plugin-sdk";
import type { ChannelPlugin } from "openclaw/plugin-sdk";

import { FeishuConfigSchema } from "./config-schema.js";
import {
  deleteFeishuAccount,
  listFeishuAccountIds,
  resolveDefaultFeishuAccountId,
  resolveFeishuAccount,
  ResolvedFeishuAccount,
  setFeishuAccountEnabled,
} from "./accounts.js";
import { getFeishuRuntime } from "./runtime.js";
import { feishuOnboardingAdapter } from "./onboarding.js";
import { collectFeishuStatusIssues } from "./status-issues.js";

const meta = getChatChannelMeta("feishu");

function resolveRequireMention(account: ResolvedFeishuAccount) {
  const groups = account.config.groups;
  if (!groups) return true;
  const global = groups["*"];
  if (global && typeof global.requireMention === "boolean") {
    return global.requireMention;
  }
  return true;
}

export const feishuPlugin: ChannelPlugin<ResolvedFeishuAccount> = {
  id: "feishu",
  meta: {
    ...meta,
    quickstartAllowFrom: true,
  },
  capabilities: {
    chatTypes: ["direct", "group", "thread"],
    reactions: true,
    threads: true,
    media: true,
  },
  onboarding: feishuOnboardingAdapter,
  pairing: {
    idLabel: "feishuSenderId",
  },
  configSchema: buildChannelConfigSchema(FeishuConfigSchema),
  config: {
    listAccountIds: (cfg) => listFeishuAccountIds(cfg),
    resolveAccount: (cfg, accountId) => resolveFeishuAccount({ cfg, accountId }),
    defaultAccountId: () => resolveDefaultFeishuAccountId(),
    setAccountEnabled: ({ cfg, accountId, enabled }) =>
      setFeishuAccountEnabled({ cfg, accountId, enabled }),
    deleteAccount: ({ cfg, accountId }) =>
      deleteFeishuAccount({ cfg, accountId }),
    isConfigured: (account) =>
      Boolean(account.config.appId && account.config.appSecret),
    describeAccount: (account) => ({
      accountId: account.accountId,
      name: account.accountId,
      enabled: account.enabled,
      configured: Boolean(account.config.appId && account.config.appSecret),
    }),
    resolveAllowFrom: ({ cfg, accountId }) =>
      resolveFeishuAccount({ cfg, accountId }).config.allowFrom ?? [],
    formatAllowFrom: ({ allowFrom }) =>
      (allowFrom ?? [])
        .map((entry) => String(entry).trim())
        .filter(Boolean),
  },
  security: {
    resolveDmPolicy: ({ cfg, accountId, account }) => {
      const pathBase = accountId
        ? `channels.feishu.accounts.${accountId}.`
        : "channels.feishu.";
      return {
        policy: account.config.dmPolicy ?? "pairing",
        allowFrom: account.config.allowFrom ?? [],
        policyPath: `${pathBase}dmPolicy`,
        allowFromPath: `${pathBase}`,
        approveHint: formatPairingApproveHint("feishu"),
        normalizeEntry: (raw) => String(raw).trim(),
      };
    },
    collectWarnings: () => [],
  },
  groups: {
    resolveRequireMention: ({ cfg, accountId }) =>
      resolveRequireMention(resolveFeishuAccount({ cfg, accountId })),
  },
  messaging: {
    normalizeTarget: (target) => (target ?? "").trim(),
    targetResolver: {
      looksLikeId: (value) => Boolean(value?.trim()),
      hint: "<chat_id>",
    },
  },
  outbound: {
    deliveryMode: "direct",
    sendText: async ({ to, text, accountId, replyToId, threadId }) => {
      return getFeishuRuntime().sendText({
        to,
        text,
        accountId,
        replyToId,
        threadId,
      });
    },
    sendMedia: async ({ to, text, mediaUrl, accountId, replyToId, threadId }) => {
      return getFeishuRuntime().sendMedia({
        to,
        text,
        mediaUrl,
        accountId,
        replyToId,
        threadId,
      });
    },
  },
  status: {
    defaultRuntime: {
      accountId: DEFAULT_ACCOUNT_ID,
      running: false,
      lastError: null,
    },
    collectStatusIssues: collectFeishuStatusIssues,
    buildChannelSummary: ({ snapshot }) => ({
      configured: snapshot?.configured ?? false,
      running: snapshot?.running ?? false,
      mode: snapshot?.mode ?? null,
      connected: snapshot?.connected ?? null,
      lastEventAt: snapshot?.lastEventAt ?? null,
      lastError: snapshot?.lastError ?? null,
    }),
    buildAccountSnapshot: ({ account, runtime }) => ({
      accountId: account.accountId,
      name: account.accountId,
      enabled: account.enabled,
      configured: Boolean(account.config.appId && account.config.appSecret),
      running: runtime?.running ?? false,
      connected: runtime?.connected ?? false,
      mode: account.config.mode ?? "ws",
      lastEventAt: runtime?.lastEventAt ?? null,
      lastError: runtime?.lastError ?? null,
      verificationToken: account.config.verificationToken,
      encryptKey: account.config.encryptKey ? "configured" : undefined,
    }),
  },
  setup: {
    resolveAccountId: ({ accountId }) => normalizeAccountId(accountId),
  },
  gateway: {
    startAccount: async (ctx) => {
      await getFeishuRuntime().startProvider({
        account: ctx.account,
        abortSignal: ctx.abortSignal,
        statusSink: (snapshot) =>
          ctx.setStatus({
            accountId: ctx.accountId,
            ...snapshot,
          }),
      });
    },
    stopAccount: async (ctx) => {
      await getFeishuRuntime().stopProvider(ctx.account.accountId);
    },
  },
};

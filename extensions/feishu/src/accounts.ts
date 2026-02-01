import { z } from "zod";

import {
  DEFAULT_ACCOUNT_ID,
  openclawConfig,
  deleteAccountFromConfigSection,
  setAccountEnabledInConfigSection,
} from "openclaw/plugin-sdk";

import { FeishuConfigSchema } from "./config-schema.js";

const FEISHU_CHANNEL_KEY = "feishu";

type FeishuConfig = z.infer<typeof FeishuConfigSchema>;
type FeishuAccountSettings = Omit<FeishuConfig, "accounts">;

export type ResolvedFeishuAccount = {
  accountId: string;
  name: string;
  enabled: boolean;
  config: FeishuAccountSettings;
};

function getChannelConfig(cfg: openclawConfig): FeishuConfig {
  return (cfg.channels?.feishu as FeishuConfig) ?? {};
}

function buildBaseSettings(cfg: openclawConfig): FeishuAccountSettings {
  const section = getChannelConfig(cfg);
  const { accounts, ...base } = section;
  return base;
}

export function listFeishuAccountIds(cfg: openclawConfig): string[] {
  const section = getChannelConfig(cfg);
  const accountIds = section.accounts ? Object.keys(section.accounts) : [];
  const customAccounts = accountIds.filter((id) => id !== DEFAULT_ACCOUNT_ID);
  return Array.from(
    new Set([DEFAULT_ACCOUNT_ID, ...customAccounts]),
  );
}

export function resolveDefaultFeishuAccountId(): string {
  return DEFAULT_ACCOUNT_ID;
}

function mergeGroups(
  base?: FeishuAccountSettings["groups"],
  override?: FeishuAccountSettings["groups"],
): FeishuAccountSettings["groups"] | undefined {
  if (!base && !override) return undefined;
  return {
    ...(base ?? {}),
    ...(override ?? {}),
  };
}

export function resolveFeishuAccount(params: {
  cfg: openclawConfig;
  accountId?: string | null;
}): ResolvedFeishuAccount {
  const accountId = params.accountId?.trim() || DEFAULT_ACCOUNT_ID;
  const section = getChannelConfig(params.cfg);
  const overrides = section.accounts?.[accountId] ?? {};
  const baseSettings = buildBaseSettings(params.cfg);
  const mergedConfig: FeishuAccountSettings = {
    ...baseSettings,
    ...overrides,
    groups: mergeGroups(baseSettings.groups, overrides.groups),
  };
  const enabled = Boolean(overrides.enabled ?? baseSettings.enabled ?? false);
  return {
    accountId,
    name: accountId,
    enabled,
    config: mergedConfig,
  };
}

export function setFeishuAccountEnabled({
  cfg,
  accountId,
  enabled,
}: {
  cfg: openclawConfig;
  accountId?: string;
  enabled: boolean;
}) {
  return setAccountEnabledInConfigSection({
    cfg,
    channelKey: FEISHU_CHANNEL_KEY,
    accountId: accountId ?? DEFAULT_ACCOUNT_ID,
    enabled,
    allowTopLevel: true,
  });
}

export function deleteFeishuAccount({
  cfg,
  accountId,
}: {
  cfg: openclawConfig;
  accountId?: string;
}) {
  return deleteAccountFromConfigSection({
    cfg,
    channelKey: FEISHU_CHANNEL_KEY,
    accountId: accountId ?? DEFAULT_ACCOUNT_ID,
  });
}

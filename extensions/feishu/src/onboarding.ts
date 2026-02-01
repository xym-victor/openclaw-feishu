import { DEFAULT_ACCOUNT_ID, formatDocsLink, normalizeAccountId } from "openclaw/plugin-sdk";
import type { openclawConfig } from "openclaw/plugin-sdk";
import type {
  ChannelOnboardingAdapter,
  ChannelOnboardingDmPolicy,
} from "openclaw/plugin-sdk";
import type { WizardPrompter } from "openclaw/plugin-sdk";

const channel = "feishu" as const;

function setFeishuDmPolicy(cfg: openclawConfig, policy: "pairing" | "allowlist" | "open" | "disabled"): openclawConfig {
  return {
    ...cfg,
    channels: {
      ...cfg.channels,
      feishu: {
        ...cfg.channels?.feishu,
        dmPolicy: policy,
      },
    },
  };
}

const dmPolicy: ChannelOnboardingDmPolicy = {
  label: "Feishu",
  channel,
  policyKey: "channels.feishu.dmPolicy",
  allowFromKey: "channels.feishu.allowFrom",
  getCurrent: (cfg) => (cfg.channels?.feishu?.dmPolicy as any) ?? "pairing",
  setPolicy: (cfg, policy) => setFeishuDmPolicy(cfg, policy as "pairing" | "allowlist" | "open" | "disabled"),
};

export const feishuOnboardingAdapter: ChannelOnboardingAdapter = {
  channel,
  dmPolicy,
  getStatus: async ({ cfg }) => {
    const configured = Boolean(cfg.channels?.feishu?.appId && cfg.channels?.feishu?.appSecret);
    return {
      channel,
      configured,
      statusLines: [
        configured
          ? "Feishu credentials set"
          : "Configure Feishu App ID + App Secret (see docs)",
      ],
      selectionHint: configured ? "ready" : "needs credentials",
    };
  },
  configure: async ({ cfg, prompter, accountOverrides }) => {
    const override = accountOverrides.feishu?.trim();
    const accountId = override ? normalizeAccountId(override) ?? DEFAULT_ACCOUNT_ID : DEFAULT_ACCOUNT_ID;
    await prompter.note(
      [
        "Feishu: create an enterprise custom app �?enable 消息助手机器�?,
        "Fill App ID + App Secret below and select long connection (recommended).",
        `Docs: ${formatDocsLink("/channels/feishu", "Feishu channel")}`,
      ].join("\n"),
      "Feishu setup",
    );
    const appId = String(
      await prompter.text({
        message: "Feishu App ID",
        validate: (value) => (value?.trim() ? undefined : "Required"),
      }),
    ).trim();
    const appSecret = String(
      await prompter.text({
        message: "Feishu App Secret",
        validate: (value) => (value?.trim() ? undefined : "Required"),
      }),
    ).trim();
    const mode = await prompter.select({
      message: "Feishu mode",
      options: [
        { label: "Long connection (WebSocket, recommended)", value: "ws" },
        { label: "Webhook (requires public endpoint)", value: "webhook" },
      ],
      initialValue: cfg.channels?.feishu?.mode ?? "ws",
    });
    let verificationToken: string | undefined;
    let encryptKey: string | undefined;
    let webhookPath: string | undefined;
    if (mode === "webhook") {
      verificationToken = String(
        await prompter.text({
          message: "Feishu Verification Token",
          validate: (value) => (value?.trim() ? undefined : "Required"),
        }),
      ).trim();
      encryptKey = String(
        await prompter.text({
          message: "Feishu Encrypt Key (optional)",
          initialValue: cfg.channels?.feishu?.encryptKey ?? "",
        }),
      ).trim();
      const path = String(
        await prompter.text({
          message: "Webhook path",
          initialValue: cfg.channels?.feishu?.webhookPath ?? "/feishu-webhook",
        }),
      ).trim();
      webhookPath = path || "/feishu-webhook";
    }
    return {
      ...cfg,
      channels: {
        ...cfg.channels,
        feishu: {
          ...cfg.channels?.feishu,
          enabled: true,
          appId,
          appSecret,
          mode,
          ...(verificationToken ? { verificationToken } : {}),
          ...(encryptKey ? { encryptKey } : {}),
          ...(webhookPath ? { webhookPath } : {}),
        },
      },
    };
  },
};

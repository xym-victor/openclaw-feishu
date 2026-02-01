import type { PluginRuntime } from "openclaw/plugin-sdk";

import { FeishuClient } from "./client.js";
import { FeishuProvider, FeishuProviderOptions } from "./provider.js";
import {
  registerFeishuWebhookTarget,
  resolveWebhookPathFromAccount,
} from "./webhook.js";
import { normalizeFeishuEvent } from "./normalize.js";
import { processFeishuInboundEvent } from "./event-handler.js";
import type { ResolvedFeishuAccount } from "./accounts.js";
import type { FeishuEvent, FeishuSendContext, FeishuSendResult } from "./types.js";

export class FeishuRuntime {
  private readonly providers = new Map<string, FeishuProvider>();
  private readonly clients = new Map<string, FeishuClient>();
  private readonly webhookStops = new Map<string, () => void>();
  private readonly statusSinks = new Map<string, (snapshot: Record<string, unknown>) => void>();
  private readonly thinkingPlaceholders = new Map<string, { timeoutId: any; messageId?: string }>();

  constructor(public readonly pluginRuntime: PluginRuntime) { }

  async startProvider(params: {
    account: ResolvedFeishuAccount;
    abortSignal?: AbortSignal;
    statusSink?: (snapshot: Record<string, unknown>) => void;
  }) {
    const accountId = params.account.accountId;
    const client = this.getOrCreateClient(params.account);
    const providerConfig: FeishuProviderOptions = {
      appId: params.account.config.appId ?? "",
      appSecret: params.account.config.appSecret ?? "",
      mode: params.account.config.mode === "webhook" ? "webhook" : "ws",
      tenantKey: params.account.config.tenantKey,
      verificationToken: params.account.config.verificationToken,
      encryptKey: params.account.config.encryptKey,
    };

    if (!providerConfig.appId || !providerConfig.appSecret) {
      throw new Error(`Feishu account ${accountId} missing appId/appSecret`);
    }

    this.statusSinks.set(accountId, params.statusSink ?? (() => { }));
    if (providerConfig.mode === "webhook") {
      const stop = registerFeishuWebhookTarget({
        account: params.account,
        runtime: this.pluginRuntime,
        onEvent: (event) => this.handleEvent(accountId, event),
        statusSink: params.statusSink,
        path: resolveWebhookPathFromAccount(params.account),
      });
      this.webhookStops.set(accountId, stop);
    } else {
      const provider = new FeishuProvider(client, providerConfig);
      provider.onEvent((event) => this.handleEvent(accountId, event));
      this.providers.set(accountId, provider);
      await provider.start(params.abortSignal);
    }

    params.statusSink?.({
      accountId,
      configured: true,
      running: true,
      mode: providerConfig.mode,
      connected: providerConfig.mode === "ws",
      lastEventAt: Date.now(),
    });
  }

  async stopProvider(accountId: string) {
    const provider = this.providers.get(accountId);
    const stopWebhook = this.webhookStops.get(accountId);
    if (provider) {
      provider.stop();
      this.providers.delete(accountId);
    }
    stopWebhook?.();
    this.webhookStops.delete(accountId);
    this.clients.delete(accountId);
    this.statusSinks.get(accountId)?.({ running: false, connected: false });
    this.statusSinks.delete(accountId);
  }

  async sendText(ctx: FeishuSendContext): Promise<FeishuSendResult> {
    const accountId = ctx.accountId;
    const chatId = ctx.to;
    if (!accountId || !chatId) {
      throw new Error("Feishu accountId or chatId missing");
    }
    this.clearThinking(accountId, chatId);
    const client = this.getClient(accountId);
    const result = await client.sendMessage({
      chatId,
      msgType: "text",
      content: { text: ctx.text ?? "" },
      rootId: ctx.replyToId ?? undefined,
      parentId: ctx.threadId ? String(ctx.threadId) : undefined,
    });
    return {
      channel: "feishu",
      chatId,
      messageId: result.data?.message_id ?? "",
      timestamp: Date.now(),
    };
  }

  private clearThinking(accountId: string, chatId: string) {
    const key = `${accountId}:${chatId}`;
    const entry = this.thinkingPlaceholders.get(key);
    if (!entry) return;
    clearTimeout(entry.timeoutId);
    if (entry.messageId) {
      const client = this.clients.get(accountId);
      client?.deleteMessage(entry.messageId).catch(() => { });
    }
    this.thinkingPlaceholders.delete(key);
  }

  async sendMedia(ctx: FeishuSendContext): Promise<FeishuSendResult> {
    const accountId = ctx.accountId;
    const chatId = ctx.to;
    if (!accountId || !chatId || !ctx.mediaUrl) {
      throw new Error("Feishu accountId, chatId or mediaUrl missing");
    }
    this.clearThinking(accountId, chatId);
    const client = this.getClient(accountId);

    try {
      // Attempt native upload if media tools are available
      const media = (this.pluginRuntime as any).media || (this.pluginRuntime as any).channel?.media;
      if (media && typeof media.fetchRemoteMedia === "function") {
        const loaded = await media.fetchRemoteMedia(ctx.mediaUrl);
        if (loaded && loaded.buffer) {
          const contentType = loaded.contentType || "";
          const filename = loaded.filename || `file_${Date.now()}`;

          if (contentType.startsWith("image/")) {
            const imageKey = await client.uploadImage(loaded.buffer, filename);
            const result = await client.sendMessage({
              chatId,
              msgType: "image",
              content: { image_key: imageKey },
              rootId: ctx.replyToId ?? undefined,
              parentId: ctx.threadId ? String(ctx.threadId) : undefined,
            });
            return {
              channel: "feishu",
              chatId,
              messageId: result.data?.message_id ?? "",
              timestamp: Date.now(),
            };
          } else {
            // Treat as generic file for other types
            // Mapping common types for Feishu
            let feishuFileType: any = "stream";
            if (contentType === "audio/opus") feishuFileType = "opus";
            else if (contentType === "video/mp4") feishuFileType = "mp4";
            else if (contentType === "application/pdf") feishuFileType = "pdf";

            const fileKey = await client.uploadFile(loaded.buffer, filename, feishuFileType);
            const msgType = feishuFileType === "mp4" ? "video" : (feishuFileType === "opus" ? "audio" : "file");
            const result = await client.sendMessage({
              chatId,
              msgType: msgType as any,
              content: { file_key: fileKey },
              rootId: ctx.replyToId ?? undefined,
              parentId: ctx.threadId ? String(ctx.threadId) : undefined,
            });
            return {
              channel: "feishu",
              chatId,
              messageId: result.data?.message_id ?? "",
              timestamp: Date.now(),
            };
          }
        }
      }
    } catch (err) {
      this.pluginRuntime.log?.warn?.(`[feishu/${accountId}] Native media upload failed, falling back to card: ${String(err)}`);
    }

    // Fallback to interactive card
    const result = await client.sendMessage({
      chatId,
      msgType: "interactive",
      content: {
        card: {
          config: { wide_screen_mode: true },
          header: {
            title: {
              tag: "plain_text",
              content: ctx.text ?? "Media",
            },
          },
          elements: [
            {
              tag: "markdown",
              content: ctx.text ?? "",
            },
            {
              tag: "action",
              actions: [
                {
                  tag: "button",
                  type: "primary",
                  text: { tag: "plain_text", content: "打开链接" },
                  url: ctx.mediaUrl,
                },
              ],
            },
          ],
        },
      },
      rootId: ctx.replyToId ?? undefined,
      parentId: ctx.threadId ? String(ctx.threadId) : undefined,
    });
    return {
      channel: "feishu",
      chatId,
      messageId: result.data?.message_id ?? "",
      timestamp: Date.now(),
    };
  }

  private getOrCreateClient(account: ResolvedFeishuAccount): FeishuClient {
    const cached = this.clients.get(account.accountId);
    if (cached) return cached;
    const client = new FeishuClient({
      appId: account.config.appId ?? "",
      appSecret: account.config.appSecret ?? "",
      tenantKey: account.config.tenantKey,
    });
    this.clients.set(account.accountId, client);
    return client;
  }

  private getClient(accountId?: string) {
    if (!accountId) {
      throw new Error("Feishu accountId is required to send");
    }
    const client = this.clients.get(accountId);
    if (!client) {
      throw new Error(`Feishu client for ${accountId} not initialized`);
    }
    return client;
  }

  private async handleEvent(accountId: string, event: FeishuEvent) {
    const normalized = normalizeFeishuEvent(event);
    if (!normalized) return;
    this.pluginRuntime.log?.info?.(`[feishu/${accountId}] ${normalized.msgType}`, {
      eventType: normalized.eventType,
      chatId: normalized.chatId,
      messageId: normalized.messageId,
    });
    if (!normalized.chatId) return;
    try {
      const cfg = await this.pluginRuntime.config.loadConfig();

      // Thinking indicator logic
      const sessionKey = `${accountId}:${normalized.chatId}`;
      const threshold = (cfg.channels?.feishu as any)?.thinkingThresholdMs ?? 3000;

      const timeoutId = setTimeout(async () => {
        try {
          const client = this.getClient(accountId);
          const res = await client.sendMessage({
            chatId: normalized.chatId,
            msgType: "text",
            content: { text: "正在思考..." },
            rootId: normalized.messageId, // Reply to the trigger message
          });
          const entry = this.thinkingPlaceholders.get(sessionKey);
          if (entry) {
            entry.messageId = res.data.message_id;
          }
        } catch (err) {
          // Ignore thinking indicator failures
        }
      }, threshold);
      this.thinkingPlaceholders.set(sessionKey, { timeoutId });

      await processFeishuInboundEvent({
        cfg,
        accountId,
        normalized,
        pluginRuntime: this.pluginRuntime,
      });
      this.statusSinks.get(accountId)?.({ lastEventAt: Date.now() });
    } catch (err) {
      this.clearThinking(accountId, normalized.chatId);
      this.statusSinks.get(accountId)?.({ lastError: String(err) });
      this.pluginRuntime.log?.warn?.(`[feishu/${accountId}] inbound processing failed: ${String(err)}`);
    }
  }

  async addReaction(
    accountId: string,
    params: { chatId: string; messageId: string; emoji: string },
  ) {
    const client = this.getClient(accountId);
    return client.addReaction(params);
  }

  async removeReaction(
    accountId: string,
    params: { chatId: string; messageId: string; emoji: string },
  ) {
    const client = this.getClient(accountId);
    return client.removeReaction(params);
  }

  async queryReadUsers(accountId: string, messageId: string) {
    const client = this.getClient(accountId);
    return client.queryReadUsers(messageId);
  }

  async fetchHistory(
    accountId: string,
    params: { chatId: string; pageSize?: number; pageToken?: string },
  ) {
    const client = this.getClient(accountId);
    return client.fetchHistory(params);
  }
}

let runtime: FeishuRuntime | null = null;

export function setFeishuRuntime(next: PluginRuntime) {
  runtime = new FeishuRuntime(next);
}

export function getFeishuRuntime(): FeishuRuntime {
  if (!runtime) {
    throw new Error("Feishu runtime not initialized");
  }
  return runtime;
}

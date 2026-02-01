import WebSocket from "ws";

import type { FeishuClient } from "./client.js";
import type { FeishuEvent } from "./types.js";

export type FeishuProviderOptions = {
  appId: string;
  appSecret: string;
  mode: "ws" | "webhook";
  tenantKey?: string;
  verificationToken?: string;
  encryptKey?: string;
};

// Local minimal AbortSignal-like type to avoid relying on global DOM typings.
type AbortSignalLike = {
  aborted: boolean;
  addEventListener?: (type: "abort", listener: () => void, options?: { once?: boolean }) => void;
};

type EventHandler = (event: FeishuEvent) => Promise<void>;

export class FeishuProvider {
  private ws?: WebSocket;
  private readonly handlers: EventHandler[] = [];
  private stopping = false;
  private reconnectAttempts = 0;

  constructor(private readonly client: FeishuClient, private readonly options: FeishuProviderOptions) {}

  onEvent(handler: EventHandler) {
    this.handlers.push(handler);
  }

  async start(abortSignal?: AbortSignalLike) {
    if (this.options.mode === "webhook") {
      // Webhook mode handled outside of WebSocket, so nothing to start.
      return;
    }
    await this.connect(abortSignal);
  }

  stop() {
    this.stopping = true;
    this.ws?.terminate();
    this.ws = undefined;
  }

  private async connect(abortSignal?: AbortSignalLike) {
    if (this.stopping || abortSignal?.aborted) return;
    const url = new URL("wss://open.feishu.cn/open-apis/stream/v1/subscribe");
    url.searchParams.set("app_id", this.options.appId);
    url.searchParams.set("app_secret", this.options.appSecret);
    if (this.options.tenantKey) url.searchParams.set("tenant_key", this.options.tenantKey);

    this.ws = new WebSocket(url.toString(), {
      handshakeTimeout: 5_000,
    });

    this.ws.on("open", () => {
      this.reconnectAttempts = 0;
    });

    this.ws.on("message", (message) => {
      this.handleMessage(message.toString());
    });

    this.ws.on("close", () => {
      if (this.stopping || abortSignal?.aborted) return;
      this.scheduleReconnect(abortSignal);
    });

    this.ws.on("error", () => {
      if (this.stopping || abortSignal?.aborted) return;
      this.scheduleReconnect(abortSignal);
    });

    abortSignal?.addEventListener("abort", () => this.stop(), { once: true });
  }

  private scheduleReconnect(abortSignal?: AbortSignalLike) {
    if (this.stopping || abortSignal?.aborted) return;
    const delay = Math.min(30_000, 1000 * 2 ** this.reconnectAttempts);
    this.reconnectAttempts += 1;
    setTimeout(() => this.connect(abortSignal), delay);
  }

  private async handleMessage(raw: string) {
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(raw);
    } catch {
      return;
    }
    const header = (payload.header ?? {}) as Record<string, unknown>;
    const detail = (payload.event ?? {}) as Record<string, unknown>;
    const eventType =
      (header.event_type as string) ??
      (detail.event_type as string) ??
      (payload.type as string) ??
      "";
    const event: FeishuEvent = {
      payload,
      header,
      event: detail,
      eventType,
    };
    await Promise.all(this.handlers.map((handler) => handler(event)));
  }
}

import { createHash, createCipheriv, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";

import { describe, expect, it, vi } from "vitest";

import type { ResolvedFeishuAccount } from "./accounts.js";
import { handleFeishuWebhookRequest, registerFeishuWebhookTarget } from "./webhook.js";

function createMockRequest(
  method: string,
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): IncomingMessage {
  const req = new EventEmitter() as IncomingMessage;
  req.method = method;
  req.url = url;
  req.headers = headers;
  (req as unknown as { socket: { remoteAddress: string } }).socket = { remoteAddress: "127.0.0.1" };
  Promise.resolve().then(() => {
    const raw = typeof body === "string" ? body : JSON.stringify(body);
    req.emit("data", Buffer.from(raw));
    req.emit("end");
  });
  return req;
}

function createMockResponse(): ServerResponse & { body: string; statusCode: number } {
  const res = {
    statusCode: 200,
    body: "",
    setHeader: vi.fn(),
    end: vi.fn((data?: string) => {
      res.body = data ?? "";
    }),
  } as unknown as ServerResponse & { body: string; statusCode: number };
  return res;
}

function encryptPayload(payload: string, encryptKey: string) {
  const key = createHash("sha256").update(encryptKey).digest();
  const iv = randomBytes(16);
  const random = randomBytes(16);
  const msg = Buffer.from(payload, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(msg.length, 0);
  const appId = Buffer.from("cli_dummy", "utf8");
  const plain = Buffer.concat([random, len, msg, appId]);
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, encrypted]).toString("base64");
}

function createAccount(config: Partial<ResolvedFeishuAccount["config"]>): ResolvedFeishuAccount {
  return {
    accountId: "default",
    name: "default",
    enabled: true,
    config: {
      appId: "cli_test",
      appSecret: "secret",
      mode: "webhook",
      ...config,
    },
  };
}

describe("Feishu webhook handler", () => {
  it("rejects non-POST requests", async () => {
    const account = createAccount({ webhookPath: "/feishu-webhook" });
    const unregister = registerFeishuWebhookTarget({
      account,
      runtime: {},
      onEvent: vi.fn().mockResolvedValue(undefined),
      path: "/feishu-webhook",
    });

    const req = createMockRequest("GET", "/feishu-webhook", {});
    const res = createMockResponse();
    const handled = await handleFeishuWebhookRequest(req, res);

    expect(handled).toBe(true);
    expect(res.statusCode).toBe(405);
    unregister();
  });

  it("returns challenge for url verification", async () => {
    const account = createAccount({ webhookPath: "/feishu-webhook", verificationToken: "token" });
    const unregister = registerFeishuWebhookTarget({
      account,
      runtime: {},
      onEvent: vi.fn().mockResolvedValue(undefined),
      path: "/feishu-webhook",
    });

    const req = createMockRequest("POST", "/feishu-webhook", {
      type: "url_verification",
      challenge: "challenge",
      token: "token",
    });
    const res = createMockResponse();
    const handled = await handleFeishuWebhookRequest(req, res);

    expect(handled).toBe(true);
    expect(res.body).toContain("challenge");
    unregister();
  });

  it("rejects invalid verification token", async () => {
    const account = createAccount({ webhookPath: "/feishu-webhook", verificationToken: "token" });
    const unregister = registerFeishuWebhookTarget({
      account,
      runtime: {},
      onEvent: vi.fn().mockResolvedValue(undefined),
      path: "/feishu-webhook",
    });

    const req = createMockRequest("POST", "/feishu-webhook", {
      header: { token: "wrong" },
      event: {},
    });
    const res = createMockResponse();
    const handled = await handleFeishuWebhookRequest(req, res);

    expect(handled).toBe(true);
    expect(res.statusCode).toBe(401);
    unregister();
  });

  it("decrypts encrypted payloads", async () => {
    const account = createAccount({
      webhookPath: "/feishu-webhook",
      verificationToken: "token",
      encryptKey: "encryptKey",
    });
    const onEvent = vi.fn().mockResolvedValue(undefined);
    const unregister = registerFeishuWebhookTarget({
      account,
      runtime: {},
      onEvent,
      path: "/feishu-webhook",
    });

    const inner = {
      header: { token: "token", event_type: "im.message.receive_v1" },
      event: { message: { chat_id: "oc_1", message_id: "om_1", message_type: "text", content: "{\"text\":\"hi\"}" } },
    };
    const encrypt = encryptPayload(JSON.stringify(inner), "encryptKey");
    const req = createMockRequest("POST", "/feishu-webhook", { encrypt });
    const res = createMockResponse();
    const handled = await handleFeishuWebhookRequest(req, res);

    expect(handled).toBe(true);
    expect(onEvent).toHaveBeenCalled();
    unregister();
  });
});

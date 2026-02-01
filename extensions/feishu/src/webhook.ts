import { createDecipheriv, createHash } from "node:crypto";
import { IncomingMessage, ServerResponse } from "node:http";

import type { ResolvedFeishuAccount } from "./accounts.js";
import type { FeishuEvent } from "./types.js";

type WebhookTarget = {
  account: ResolvedFeishuAccount;
  runtime: {
    log?: { info?: (msg: string) => void; warn?: (msg: string) => void };
  };
  onEvent: (event: FeishuEvent) => Promise<void>;
  statusSink?: (snapshot: Record<string, unknown>) => void;
  path: string;
};

const DEFAULT_WEBHOOK_PATH = "/feishu-webhook";
const webhookTargets = new Map<string, WebhookTarget[]>();

function normalizeWebhookPath(path: string) {
  if (!path.startsWith("/")) return `/${path}`;
  return path;
}

async function readJsonBody(
  req: IncomingMessage,
  maxBytes: number,
): Promise<{ ok: true; value: unknown; raw: string } | { ok: false; error: string }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > maxBytes) return { ok: false, error: "payload too large" };
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  try {
    return { ok: true, value: JSON.parse(raw), raw };
  } catch {
    return { ok: false, error: "invalid json" };
  }
}

function decryptPayload(encrypt: string, encryptKey: string): string | null {
  try {
    const cipher = Buffer.from(encrypt, "base64");
    if (cipher.length <= 16) return null;
    const key = createHash("sha256").update(encryptKey).digest();
    const iv = cipher.subarray(0, 16);
    const data = cipher.subarray(16);
    const decipher = createDecipheriv("aes-256-cbc", key, iv);
    const plaintext = Buffer.concat([decipher.update(data), decipher.final()]);
    if (plaintext.length <= 20) return null;
    const content = plaintext.subarray(16);
    const msgLen = content.readUInt32BE(0);
    const start = 4;
    const end = start + msgLen;
    if (end > content.length) return null;
    return content.subarray(start, end).toString("utf8");
  } catch {
    return null;
  }
}

function resolveVerificationToken(payload: Record<string, unknown>) {
  const header = payload.header as Record<string, unknown> | undefined;
  return (header?.token as string | undefined) ?? (payload.token as string | undefined);
}

function buildEventPayload(payload: Record<string, unknown>): FeishuEvent {
  const header = (payload.header ?? {}) as Record<string, unknown>;
  const detail = (payload.event ?? {}) as Record<string, unknown>;
  const eventType =
    (header.event_type as string) ??
    (detail.event_type as string) ??
    (payload.type as string) ??
    "";
  return {
    payload,
    header,
    event: detail,
    eventType,
  };
}

export function registerFeishuWebhookTarget(target: WebhookTarget) {
  const path = normalizeWebhookPath(target.path);
  const next = webhookTargets.get(path) ?? [];
  webhookTargets.set(path, [...next, { ...target, path }]);
  return () => {
    const entries = webhookTargets.get(path) ?? [];
    const updated = entries.filter((entry) => entry !== target);
    if (updated.length === 0) {
      webhookTargets.delete(path);
    } else {
      webhookTargets.set(path, updated);
    }
  };
}

export async function handleFeishuWebhookRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = normalizeWebhookPath(url.pathname);
  const targets = webhookTargets.get(path);
  if (!targets || targets.length === 0) return false;

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST");
    res.end("Method Not Allowed");
    return true;
  }

  const body = await readJsonBody(req, 1024 * 1024);
  if (!body.ok) {
    res.statusCode = body.error === "payload too large" ? 413 : 400;
    res.end(body.error);
    return true;
  }

  let payload = body.value as Record<string, unknown>;
  const encryptedTargets = targets.filter((target) => Boolean(target.account.config.encryptKey));
  if (typeof payload.encrypt === "string") {
    const decryptTarget = encryptedTargets[0];
    if (!decryptTarget?.account.config.encryptKey) {
      res.statusCode = 401;
      res.end("encrypt key missing");
      return true;
    }
    const decrypted = decryptPayload(payload.encrypt, decryptTarget.account.config.encryptKey);
    if (!decrypted) {
      res.statusCode = 400;
      res.end("decrypt failed");
      return true;
    }
    try {
      payload = JSON.parse(decrypted) as Record<string, unknown>;
    } catch {
      res.statusCode = 400;
      res.end("invalid decrypted payload");
      return true;
    }
  }

  const verificationToken = resolveVerificationToken(payload);
  const matching = targets.filter((target) => {
    const token = target.account.config.verificationToken;
    if (!token) return true;
    return token === verificationToken;
  });
  if (matching.length === 0) {
    res.statusCode = 401;
    res.end("unauthorized");
    return true;
  }

  if (payload.type === "url_verification" && typeof payload.challenge === "string") {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ challenge: payload.challenge }));
    return true;
  }

  const event = buildEventPayload(payload);
  for (const target of matching) {
    target.statusSink?.({ lastEventAt: Date.now() });
    target.onEvent(event).catch((err) => {
      target.runtime.log?.warn?.(`[feishu/${target.account.accountId}] webhook event failed: ${String(err)}`);
    });
  }

  res.statusCode = 200;
  res.end("ok");
  return true;
}

export function resolveWebhookPathFromAccount(account: ResolvedFeishuAccount) {
  return normalizeWebhookPath(account.config.webhookPath?.trim() || DEFAULT_WEBHOOK_PATH);
}

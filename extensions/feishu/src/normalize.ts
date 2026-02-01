import type { FeishuEvent } from "./types.js";

export type FeishuNormalizedMessage = {
  accountEventId: string;
  chatId: string;
  chatType: string;
  eventType: string;
  messageId: string;
  rootId?: string;
  parentId?: string;
  msgType: string;
  body: string;
  senderId: string;
  senderName?: string;
  mentions: string[];
  timestamp: number;
  raw: FeishuEvent;
};

function safeParse(json: string | undefined) {
  if (!json) return undefined;
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

export function normalizeFeishuEvent(event: FeishuEvent): FeishuNormalizedMessage | null {
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  const header = (event.header ?? (payload.header as Record<string, unknown>)) ?? {};
  const detail = (event.event ?? (payload.event as Record<string, unknown>)) ?? {};
  const eventType =
    event.eventType ??
    (header.event_type as string) ??
    (detail.event_type as string) ??
    (payload.type as string) ??
    "";

  const message = detail.message as Record<string, unknown> | undefined;
  const content = message?.content ? safeParse(message.content as string) : undefined;
  const chatId =
    (message?.chat_id as string | undefined) ??
    (detail.open_chat_id as string | undefined) ??
    (detail.context as Record<string, unknown> | undefined)?.open_chat_id ??
    "";

  const sender = detail.sender as Record<string, unknown> | undefined;
  const senderId = (sender?.sender_id as Record<string, unknown> | undefined)?.open_id
    ?? (sender?.sender_id as Record<string, unknown> | undefined)?.user_id
    ?? (detail.operator as Record<string, unknown> | undefined)?.open_id
    ?? "";
  const senderName =
    (sender?.sender_name as string | undefined) ??
    (detail.operator as Record<string, unknown> | undefined)?.name ??
    undefined;

  if (!chatId) return null;

  if (message) {
    return {
      accountEventId: (header.event_id as string) ?? "",
      chatId,
      chatType: (message.chat_type as string) ?? (detail.chat_type as string) ?? "",
      eventType,
      messageId: (message.message_id as string) ?? "",
      rootId: (message.root_id as string) ?? (detail.root_id as string) ?? undefined,
      parentId: (message.parent_id as string) ?? (detail.parent_id as string) ?? undefined,
      msgType: (message.message_type as string) ?? "",
      body:
        typeof content === "object"
          ? JSON.stringify(content)
          : typeof content === "string"
            ? content
            : (message.content as string) ?? "",
      senderId,
      senderName,
      mentions:
        ((message.mentions as Array<Record<string, unknown>> | undefined) ??
          (detail.mentions as Array<Record<string, unknown>> | undefined) ??
          []).map((mention) => {
            const key = mention.key as string | undefined;
            const id = mention.id as Record<string, unknown> | undefined;
            return String(key ?? id?.user_id ?? id?.open_id ?? "");
          }) ?? [],
      timestamp: Number(message.create_time ?? (detail.create_time as string) ?? Date.now()),
      raw: event,
    };
  }

  // Callback-style payloads (card actions / url previews)
  return {
    accountEventId: (header.event_id as string) ?? "",
    chatId,
    chatType: (detail.chat_type as string) ?? "",
    eventType,
    messageId:
      (detail.message_id as string) ??
      (detail.context as Record<string, unknown> | undefined)?.open_message_id ??
      "",
    msgType: eventType || "callback",
    body: JSON.stringify(detail),
    senderId,
    senderName,
    mentions: [],
    timestamp: Number(header.create_time ?? Date.now()),
    raw: event,
  };
}

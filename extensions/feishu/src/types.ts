export type FeishuEvent = {
  eventType?: string;
  header?: Record<string, unknown>;
  event?: Record<string, unknown>;
  payload?: Record<string, unknown>;
};

export type FeishuSendContext = {
  to: string;
  accountId?: string;
  text?: string;
  mediaUrl?: string;
  replyToId?: string;
  threadId?: string;
};

export type FeishuSendResult = {
  channel: "feishu";
  messageId: string;
  chatId: string;
  timestamp?: number;
};

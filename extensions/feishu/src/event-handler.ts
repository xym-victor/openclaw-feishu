import type { openclawConfig } from "openclaw/plugin-sdk";
import type { PluginRuntime } from "openclaw/plugin-sdk";

import type { FeishuNormalizedMessage } from "./normalize.js";

type ProcessFeishuInboundParams = {
  cfg: openclawConfig;
  accountId: string;
  normalized: FeishuNormalizedMessage;
  pluginRuntime: PluginRuntime;
};

function getPeerKind(chatType: string) {
  return chatType === "p2p" ? "dm" : "group";
}

export async function processFeishuInboundEvent(params: ProcessFeishuInboundParams) {
  const { normalized, accountId, pluginRuntime, cfg } = params;
  if (!normalized.chatId) return;

  const peerKind = getPeerKind(normalized.chatType);
  const route = pluginRuntime.channel.routing.resolveAgentRoute({
    cfg,
    channel: "feishu",
    accountId,
    peer: { kind: peerKind, id: normalized.chatId },
  });

  const body = normalized.body ?? "";
  const ctxPayload = pluginRuntime.channel.reply.finalizeInboundContext({
    Body: body,
    RawBody: body,
    From: `feishu:${normalized.senderId ?? normalized.chatId}`,
    To: `feishu:${normalized.chatId}`,
    SessionKey: route.sessionKey,
    AccountId: route.accountId,
    ChatType: peerKind === "dm" ? "direct" : "group",
    SenderId: normalized.senderId,
    SenderName: normalized.senderName,
    Timestamp: normalized.timestamp,
    MessageSid: normalized.messageId,
    ReplyToId: normalized.parentId,
    MessageThreadId: normalized.rootId,
    WasMentioned: (normalized.mentions?.length ?? 0) > 0,
    Provider: "feishu",
    Surface: "feishu",
    OriginatingChannel: "feishu",
    OriginatingTo: `feishu:${normalized.chatId}`,
  });

  const storePath = pluginRuntime.channel.session.resolveStorePath(cfg.session?.store, {
    agentId: route.agentId,
  });
  await pluginRuntime.channel.session.recordInboundSession({
    storePath,
    sessionKey: ctxPayload.SessionKey ?? route.sessionKey,
    ctx: ctxPayload,
    updateLastRoute:
      peerKind === "dm"
        ? {
            sessionKey: route.mainSessionKey,
            channel: "feishu",
            to: normalized.chatId,
            accountId: route.accountId,
          }
        : undefined,
    onRecordError: (err) => {
      pluginRuntime.log?.warn?.(`[feishu/${accountId}] session record failed: ${String(err)}`);
    },
  });
}

import { describe, expect, it, vi } from "vitest";

import type { openclawConfig } from "openclaw/plugin-sdk";
import type { PluginRuntime } from "openclaw/plugin-sdk";

import type { FeishuNormalizedMessage } from "./normalize.js";
import { processFeishuInboundEvent } from "./event-handler.js";

describe("processFeishuInboundEvent", () => {
  it("records DM inbound sessions with route update", async () => {
    const cfg = { session: { store: { path: "/tmp/sessions.json" } } } as openclawConfig;
    const normalized: FeishuNormalizedMessage = {
      accountEventId: "evt_1",
      chatId: "oc_1",
      chatType: "p2p",
      eventType: "im.message.receive_v1",
      messageId: "om_1",
      rootId: "om_root",
      parentId: "om_parent",
      msgType: "text",
      body: "hello",
      senderId: "ou_1",
      senderName: "Alice",
      mentions: [],
      timestamp: 1_691_000_000_000,
      raw: {},
    };
    const route = {
      agentId: "agent",
      channel: "feishu",
      accountId: "default",
      sessionKey: "session-key",
      mainSessionKey: "main-session",
      matchedBy: "default",
    };
    const recordInboundSession = vi.fn();
    const resolveStorePath = vi.fn().mockReturnValue("/tmp/sessions.json");
    const finalizeInboundContext = vi.fn((ctx) => ({ ...ctx, CommandAuthorized: true }));
    const pluginRuntime: PluginRuntime = {
      config: {
        loadConfig: vi.fn().mockResolvedValue(cfg),
      },
      channel: {
        routing: {
          resolveAgentRoute: vi.fn(() => route),
        },
        session: {
          resolveStorePath,
          recordInboundSession,
        },
        reply: {
          finalizeInboundContext,
        },
      } as unknown as PluginRuntime["channel"],
      logging: {
        warn: vi.fn(),
        info: vi.fn(),
      },
      system: {} as PluginRuntime["system"],
      media: {} as PluginRuntime["media"],
      tools: {} as PluginRuntime["tools"],
      state: {} as PluginRuntime["state"],
    } as unknown as PluginRuntime;

    await processFeishuInboundEvent({
      cfg,
      accountId: "default",
      normalized,
      pluginRuntime,
    });

    expect(finalizeInboundContext).toHaveBeenCalled();
    expect(recordInboundSession).toHaveBeenCalledWith(
      expect.objectContaining({
        storePath: "/tmp/sessions.json",
        sessionKey: "session-key",
        updateLastRoute: expect.objectContaining({
          channel: "feishu",
          to: "oc_1",
          sessionKey: "main-session",
        }),
      }),
    );
  });
});

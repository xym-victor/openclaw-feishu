Status: production-ready (Enhanced)
Channel ID: `feishu`
Aliases: `lark`
Documentation: [Feishu / Lark](file:///e:/E-commerce-202408/saleor_all/openclaw-2026.1.30/docs/channels/feishu.md)
---

# Feishu / Lark (Message Assistant Bot)

OpenClaw supports Feishu (Lark) as a high-fidelity channel. This implementation provides enterprise-grade reliability, multi-threading support, reactions, and advanced media handling.

### Key Features
- **Long-lived Connections (WebSocket)**: Connect without needing a public endpoint.
- **Webhook Support**: Standard HTTP-based event delivery.
- **Native Media Support**: Directly send images, files, audio, and video messages.
- **Thinking... Indicator**: Provides immediate feedback while AI is processing.
- **Message Threading**: Full support for Feishu's threading and reply system.
- **Reactions & History**: Synchronize reactions and fetch message history.

## Quick setup (beginner)

1) Create an **enterprise internal app** on the Feishu Open Platform and enable the **Message Assistant Bot** capability.
2) Copy the `App ID`, `App Secret`, and (if applicable) the tenant key.
3) In openclaw config, enable the `feishu` channel with **`mode: "ws"`** (long-lived connection).
4) Subscribe to `im.message.receive_v1` and grant the basic message permissions required for DMs and groups.
5) Start the gateway and verify that Feishu shows as healthy in `openclaw channels status`.

Minimal config:

```json5
{
  "channels": {
    "feishu": {
      "enabled": true,
      "appId": "your-app-id",
      "appSecret": "your-app-secret",
      "tenantKey": "optional-tenant-key",
      "mode": "ws", // "ws" (long connection) or "webhook"
      "dmPolicy": "pairing",
      "groupPolicy": "allowlist",
      "groups": { "*": { "requireMention": true } },
      "thinkingThresholdMs": 3000
    }
  }
}
```

## What it is

- A Feishu **Message Assistant** bot channel managed by the openclaw gateway.
- Deterministic routing: replies always go back to Feishu; the model does not choose channels.
- DMs share the agent’s main session; groups are isolated as `agent:<agentId>:feishu:group:<chatId>`.
- Long-lived connection is the preferred transport; webhooks are supported for public / SaaS scenarios that require a fixed callback URL.

### Advanced Features

#### Thinking... Indicator
To improve user experience, OpenClaw sends a "正在思考..." (Thinking...) message if the AI takes longer than a specific threshold to respond. This message is automatically deleted once the real response is ready.
- **Configuration**: Set `thinkingThresholdMs` (default: `3000`).

#### Native Media Support
OpenClaw automatically attempts to send media (images, videos, audio, files) as native Feishu messages. If the upload fails, it falls back to an interactive card with a direct link.
- **Supported types**: Images, MP4 videos, Opus audio, PDF/Office documents.

## Feishu console setup (Open Platform)

### 1) Create an internal app

1. Navigate to the [Feishu Open Platform](https://open.feishu.cn/app?lang=en-US).
2. Create a new **Internal App**.
3. Under **App Capabilities**, enable **Bot**.

### 2) Scope permissions

Add the following permissions to the app:

- `im:message.p2p_msg:readonly` (Read P2P messages)
- `im:message.group_msg:readonly` (Read group messages)
- `im:message:send_as_bot` (Send messages)
- `im:chat:readonly` (Read chat info)
- `im:message.p2p_msg` (Fetch P2P history)
- `im:resource:upload` (Upload media)

### 3) Configure Events (for Webhook mode only)

If using `mode: "webhook"`:
1. Set the **Event Subscription** URL to your public endpoint, for example: `https://your-domain.example.com/feishu-webhook`
2. Subscribe to `im.message.receive_v1`.

## Troubleshooting

**Feishu channel not starting or shows errors in `openclaw channels status`:**
- Verify `appId`, `appSecret`, and `tenantKey` are correct.
- Ensure the app is enabled and in the correct environment (test vs production).

**Bot does not respond in groups:**
- Confirm the group is allowed by `channels.feishu.groups`.
- If `requireMention` is `true`, the bot only responds when explicitly mentioned.

**Webhook verification fails:**
- Make sure the public URL and `webhookPath` match exactly.
- Double-check `verificationToken` and `encryptKey` values.

For deeper implementation details, see the internal design documents (`feishu-design.md` and `feishu-technical-plan.md`).

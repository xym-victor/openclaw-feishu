---
summary: "飞书渠道的配置手册，包括飞书开放平台设置与 OpenClaw 端配置"
read_when:
  - 第一次接入飞书渠道
  - 需要在 Webhook 与长连接模式间切换
---

# 飞书渠道配置指南 (OpenClaw)

```json5
{
  "channels": {
    "feishu": {
      "enabled": true,
      "appId": "your-app-id",
      "appSecret": "your-app-secret",
      "tenantKey": "optional-tenant-key",
      "mode": "ws", // 推荐使用 "ws" (长连接)
      "dmPolicy": "pairing",
      "groupPolicy": "allowlist",
      "groups": { "*": { "requireMention": true } },
      "thinkingThresholdMs": 3000 // (可选) AI 思考占位提示阈值，单位毫秒
    }
  }
}
```

## 一、飞书开放平台配置

### 1. 创建企业自建应用
- 打开 [飞书开放平台](https://open.feishu.cn/app?lang=zh-CN)，创建一个 **企业自建应用**。
- 获取 `App ID` 和 `App Secret`。

### 2. 启用机器人
- 在应用功能配置中启用 **机器人** (Bot)。
- 确保机器人可以添加到群聊。

### 3. 权限范围 (Scopes)
在“权限管理”中开通以下权限（必须）：
- **读取单聊消息 / 读取群聊消息** (`im:message.p2p_msg:readonly`, `im:message.group_msg:readonly`)
- **发送消息** (`im:message:send_as_bot`)
- **上传图片、视频、文件** (`im:resource:upload`) —— *用于原生媒体发送功能*
- **读取历史消息** (可选)
- **管理表情反应** (可选)

### 4. 事件订阅
- 订阅事件：`im.message.receive_v1` (接收消息)。
- 对于 **长连接 (ws) 模式**：在“事件订阅”页面选择“长连接”。
- 对于 **Webhook 模式**：填写公网回调 URL，并记下 `Verification Token` 和 `Encrypt Key`。

## 二、OpenClaw 配置

### 1. 基础字段
- `mode`: `"ws"` (推荐) 或 `"webhook"`。
- `dmPolicy`: 控制私聊权限 (`pairing`, `allowlist`, `open`, `disabled`)。
- `thinkingThresholdMs`: 设置后，若 AI 处理超过该时长，会展示“正在思考...”状态。

### 2. 群聊管理
- 默认配置：`groups: { "*": { "requireMention": true } }` 确保机器人只在被 @ 时回复。
- 如需特定群开启/关闭，可在 `groups` 中通过 `chat_id` 进行精准控制。

## 三、调试与验证
1. 使用 `openclaw channels status` 查看连接状态。
2. 在飞书中给机器人发消息，观察控制台是否收到归一化事件。
3. 验证图片/文件发送是否走原生 Feishu 消息（而不是交互卡片链接）。

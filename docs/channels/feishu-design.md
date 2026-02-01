---
summary: "飞书渠道的设计思路、消息流映射与高级功能对照"
read_when:
  - 了解飞书渠道如何与 OpenClaw 指令、会话及媒体能力对齐
  - 设计新的飞书交互（卡片、表单等）
---

# 飞书渠道设计方案 (OpenClaw)

## 参考资料
- 飞书消息卡片构建器：
  https://feishu.apifox.cn/doc-7518469
- 事件长连接订阅（消息事件、v1/v2 事件版本）：
  https://feishu.apifox.cn/doc-7518429
- 消息助手机器人入口（产品视角）：
  https://www.feishu.cn/hc/zh-CN/articles/185289387886

## 快速上手
1. 在飞书开放平台创建企业自建应用，勾选“消息助手机器人”能力并上线测试，获取 `appId/appSecret`。
2. 选择 **长连接模式 (SDK)** 优先接收事件与回调，无需 Webhook。
3. 订阅 `im.message.receive_v1` 消息事件，并补充需要的表情、卡片、已读等事件。
4. 使用 SDK/HTTP 回调统一处理，并将消息归一化到 `agent:<agentId>:feishu:{dm|group}:<id>` 会话。
5. 用消息发送/回复 API 回到相同 `chat_id`，群聊按 @ 触发，DM/回调走 DM 白名单或 pairing。

## 方案目标
提供尽量接近 Telegram/WhatsApp 的体验：
- 单聊 + 群聊
- 固定路由到同一会话
- 群聊提及门控 + 白名单
- **AI 交互增强**：支持“正在思考...”状态提示与原生媒体上传

## 架构概览
飞书区分 **事件** 与 **回调**，都可从长连接或 Webhook 读取。OpenClaw 的 Feishu 扩展统一抽象了这些逻辑。

### 会话路由与消息归纳
- 群聊：使用 `open_chat_id` / `chat_id` 作为会话 Key。
- DM：使用 `user_id` / `open_id` 作为会话 Key。
- 归一化字段：`sender`、`text/post content`、`attachments/mentions/media`、`msg_id`、`root_id/parent_id`。

### 高级功能封装

- **Thinking... Indicator (新增)**：
  AI 响应较慢时，自动发送“正在思考...”占位消息并在响应后删除，提升用户体感。
- **Native Media Support (新增)**：
  优先通过 Feishu API 上传图片/视频/文件，发送原生消息，失败时回退到卡片链接。
- **互动卡片 / 按钮**：支持。
- **表情反应 (收/发)**：支持。
- **消息回复 / 线程**：支持，保留 `root_id/parent_id` 结构。

## 可靠性与延迟要求
- 长连接/回调建议在 **3 秒** 内响应，以免触发飞书端的重试或超时报错。
- 幂等性：通过记录 `event_id` 与 `msg_id` 防止重复处理。

## 实施状态
- Phase 1: 基础骨架与命名空间迁移完成 (OpenClaw Branding)。
- Phase 2: 长连接通讯、事件归一化、回复/反应/历史 API 完成。
- Phase 3: **功能升级完成**：Thinking Indicator 与 Native Media 上传逻辑已接入。

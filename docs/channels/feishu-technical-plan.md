---
summary: "飞书渠道接入技术方案，从事件/回调、路由、配置到可靠性"
read_when:
  - 需要落实飞书工程任务或评估对齐程度
---

# 飞书渠道接入技术方案 (OpenClaw)

## 1. 方案目标
实现一个与 Telegram/WhatsApp 行为一致的 Feishu 渠道：
- 支持单聊、群聊、话题群。
- 会话归一化路径：`agent:<agentId>:feishu:{dm|group}:<id>`。
- **UX 增强**：引入“思考中”状态反馈与“原生媒体”发送。

## 2. 消息流与架构

### 2.1 事件接收
- **长连接 (ws)**：通过官方 SDK 订阅事件，无需暴露端口，内置鉴权。
- **Webhook**：传统 HTTP 模式，需处理验证与解密。
- **延迟要求**：飞书要求在 3 秒内确认收到事件，否则触发重试。OpenClaw 的 Runtime 负责快速响应并异步处理业务逻辑。

### 2.2 功能对齐
- **Thinking Indicator**: `handleEvent` 启动定时器，超时推送占位消息。
- **Native Media**: 调用 `im/v1/images` 或 `im/v1/files` 上传接口，获取 key 后发送对应消息类型。
- **Threading**: 透传 `root_id` / `parent_id` 确保上下文对齐。

## 3. 配置 Schema
基于 `Zod` 定义，支持：
- `appId`, `appSecret`, `mode` (`ws`/`webhook`)。
- `dmPolicy`, `groupPolicy` 安全控制。
- `thinkingThresholdMs`: 控制反馈延迟。

## 4. 实施跟踪 (2026.02 Update)

- **Phase 1: 命名空间迁移 [Done]**
  - 重命名项目为 `OpenClaw`。
  - 建立 `extensions/feishu` 插件结构。

- **Phase 2: 核心功能实现 [Done]**
  - 实现长连接通讯。
  - 完成事件归一化模型。
  - **适应性升级**：完成图片、视频、文件原生上传与发送逻辑。
  - **用户体验增强**：实现思考中状态提示并在响应后自动回收。

- **Phase 3: 文档同步与发布 [In Progress]**
  - 更新 `feishu.md`, `feishu-setup.md`, `feishu-design.md`。
  - 生成迁移与功能升级 Walkthrough。

## 5. 待办项
- [ ] 丰富更多卡片模板（如带有交互按钮的审批消息）。
- [ ] 完善 status probe 的细粒度指标采集。

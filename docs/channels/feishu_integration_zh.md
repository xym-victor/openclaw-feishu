# 飞书渠道集成指南

飞书 (Feishu/Lark) 渠道支持通过长连接 (WebSocket) 或 Webhook 模式接入 OpenClaw。

## 准备工作

1.  访问 [飞书开放平台](https://open.feishu.cn/)。
2.  创建一个新的企业自建应用。
3.  在“凭据与基础信息”中获取 **App ID** 和 **App Secret**。
4.  在“事件订阅”中添加所需的权限：
    *   `im:message` (接收消息)
    *   `im:chat` (获取群组信息)
    *   `im:resource` (获取资源文件)

## 配置 OpenClaw

在 `openclaw.json` (或通过 `onboard` 命令) 进行配置：

```json5
{
  "channels": {
    "feishu": {
      "appId": "cli_xxxxxxxx",
      "appSecret": "xxxxxxxxxxxxxxxx",
      "mode": "ws", // 推荐使用 ws (长连接) 模式，无需公网 IP
      "thinkingThresholdMs": 3000 // “正在思考...”指示器的触发延迟（毫秒）
    }
  }
}
```

## 运行模式

### 1. 长连接 (WebSocket) 模式
*   **优点**：无需配置 Webhook URL，支持内网环境，设置简单。
*   **操作**：在飞书后台“事件订阅”中，启用“机器人项目”并选择“长连接”模式。
*   **登录**：运行 `pnpm openclaw channels login --account <id>` 按照提示完成连接。

### 2. Webhook 模式
*   **优点**：延迟更低，适合生产环境大规模部署。
*   **要求**：需要公网可访问的服务器及 SSL 证书。
*   **配置**：设置 `mode: "webhook"` 并配置飞书后台的“事件订阅 URL”。

## 特色功能

### 1. 思考指示器 (Thinking Indicator)
当 AI 生成响应较慢时，OpenClaw 会自动发送“正在思考...”消息。
*   **原理**：超过 `thinkingThresholdMs` 未返回时自动发送，AI 响应后自动删除。

### 2. 原生媒体上传 (Native Media)
支持飞书特有的消息类型：
*   **图片**：直接上传至飞书，不再仅通过链接展示。
*   *语音/视频/文件**：自动识别格式并以原生卡片形式发送。

### 3. 多账户支持
您可以配置多个飞书机器人账户，OpenClaw 将自动根据 `accountId` 进行路由。

## 常见问题

*   **消息不回复**：请确保应用已启用“机器人”能力，且已通过审核并在企业内上线。
*   **权限错误**：检查是否缺失 `im:message:send_as_bot` 等发送权限。
*   **WS 连接不稳定**：请检查服务器网络环境，或尝试切换至 Webhook 模式。

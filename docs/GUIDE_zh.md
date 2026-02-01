# OpenClaw 编译与使用指南

OpenClaw 是一个多渠道、高度可扩展的机器人网关与数字助手框架。本文档将指导您如何编译并在不同平台上运行 OpenClaw。

## 核心功能

*   **多渠道支持**：微信、飞书、WhatsApp、Telegram、Slack、Discord 等。
*   **智能路由**：根据上下文自动路由消息至正确的智能体或会话。
*   **富媒体处理**：支持图片、视频、语音、文件及交互式卡片。
*   **可扩展性**：通过插件系统轻松集成新渠道或自定义功能。

## 环境要求

在开始之前，请确保您的系统已安装以下工具：

*   **Node.js**: 20.x 或更高版本（推荐使用 LTS）。
*   **pnpm**: 推荐使用包管理器 `pnpm` (`npm install -g pnpm`)。
*   **Git**: 用于克隆项目。

## 编译步骤

### 1. 克隆项目

```bash
git clone https://github.com/openclaw/openclaw.git
cd openclaw
```

### 2. 安装依赖

```bash
pnpm install
```

### 3. 构建项目

构建所有核心库、CLI 工具及桌面应用前端：

```bash
pnpm build
pnpm ui:build
```

## 运行 OpenClaw

### 配置向导 (Onboarding)

如果您是第一次运行，建议使用交互式命令行向导进行基本配置：

```bash
pnpm openclaw onboard
```

向导将引导您设置：
1.  **Identity**: 助手的名称与基础设定。
2.  **Provider**: 选择模型服务商（如 OpenAI, Anthropic, Gemini, DeepSeek 等）。
3.  **Channels**: 配置您希望使用的通讯渠道。

### 启动网关

完成配置后，启动网关：

```bash
pnpm openclaw
```

## 多平台支持

OpenClaw 支持在多种环境下运行：

### macOS (桌面端)
可以构建并运行原生 macOS 菜单栏应用：
```bash
pnpm desktop:mac:dev
```

### Linux / Windows
通过命令行运行 CLI 版本（如上所述）。

## 常用命令

*   `pnpm openclaw status`: 查看当前运行状态与渠道连接情况。
*   `pnpm openclaw channels login --account <id>`: 对特定渠道进行扫码登录（如 WhatsApp, 飞书 WS 模式）。
*   `pnpm openclaw logs --follow`: 实时查看详细运行日志。

## 核心渠道指引

### Telegram
1.  在 Telegram 找到 `@BotFather`。
2.  使用 `/newbot` 创建机器人并获取 **Token**。
3.  在配置中设置 `channels.telegram.botToken`。
4.  Telegram 支持 DMs、群组、Topic 和流式输出（Draft）。

### WhatsApp
1.  准备一个独立的手机号（推荐使用备用机+eSIM）。
2.  在配置中启用 `channels.whatsapp`。
3.  运行 `pnpm openclaw channels login --account <account_id>` 扫描生成的二维码。
4.  支持多账户并行及富媒体传输。

## 常见问题

1.  **依赖安装失败**：请尝试清理缓存 `pnpm store prune` 后重试。
2.  **端口冲突**：默认网关监听 8787 端口，可在 `config.json` 中修改。
3.  **模型连接失败**：请检查您的 API Key 是否正确，以及网络是否可以访问对应的模型 API 端点。

## Windows 进阶用法

如果您计划在 Windows 上长期运行并托管 OpenClaw，以下高级功能将非常有帮助。

### 1. 系统托管与后台运行 (Service/Daemon)
为了确保 OpenClaw 在重启后自动运行，可以使用内置的守护进程安装功能：
```bash
pnpm openclaw onboard --install-daemon
```
*   **原理**：在 Windows 上，这会通过“任务计划程序 (Scheduled Tasks)”创建一个登录时自动启动的任务。
*   **管理**：
    *   启动/重启：`pnpm openclaw restart`
    *   停止：`pnpm openclaw stop`
    *   查看状态：`pnpm openclaw status`

### 2. 网络代理配置 (Proxy)
在特定网络环境下，您可能需要配置代理以访问云端模型 (OpenAI/Anthropic) 或 Telegram API。
*   **全局代理**：设置系统环境变量 `HTTPS_PROXY`。
*   **Telegram 专属代理**：在 `config.json` 中配置：
    ```json5
    {
      "channels": {
        "telegram": {
          "proxy": "http://127.0.0.1:7890"
        }
      }
    }
    ```

### 3. 多智能体绑定 (Multi-agent Routing)
您可以让不同的渠道或账户对应不同的 AI 人格（Agent）：
```json5
{
  "bindings": [
    {
      "agentId": "work-agent",
      "match": { "channel": "feishu", "accountId": "work-bot" }
    },
    {
      "agentId": "personal-agent",
      "match": { "channel": "telegram" }
    }
  ]
}
```

### 4. 远程访问 (Tailscale)
如果您希望在外面也能访问家里的 OpenClaw 控制面板，推荐集成 Tailscale：
```json5
{
  "gateway": {
    "tailscale": {
      "mode": "serve" // 自动配置 Tailscale 域名访问
    }
  }
}
```

### 5. WSL2 最佳实践
虽然 OpenClaw 支持原生 Windows，但对于复杂的开发需求，我们强烈推荐使用 **WSL2 (Ubuntu)**。
*   **优势**：更好的路径兼容性、更快的 IO 性能、更完整的 Linux 类型工具链支持。
*   **连接**：您可以在 WSL2 中运行网关，而在 Windows 宿主机上运行桌面客户端或浏览器访问控制台。

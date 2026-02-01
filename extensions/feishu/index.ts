import type { openclawPluginApi } from "openclaw/plugin-sdk";
import { emptyPluginConfigSchema } from "openclaw/plugin-sdk";

import { feishuPlugin } from "./src/channel.js";
import { handleFeishuWebhookRequest } from "./src/webhook.js";
import { setFeishuRuntime } from "./src/runtime.js";

const plugin = {
  id: "feishu",
  name: "Feishu channel plugin",
  description: "Feishu channel integration (long connection + webhook)",
  configSchema: emptyPluginConfigSchema(),
  register(api: openclawPluginApi) {
    setFeishuRuntime(api.runtime);
    api.registerChannel({ plugin: feishuPlugin });
    api.registerHttpHandler(handleFeishuWebhookRequest);
  },
};

export default plugin;

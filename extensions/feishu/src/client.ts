import { createHash } from "node:crypto";

const API_BASE = "https://open.feishu.cn/open-apis";

export type FeishuClientParams = {
  appId: string;
  appSecret: string;
  tenantKey?: string;
};

type TokenCache = {
  value: string;
  expiresAt: number;
};

export type FeishuApiResponse<T = Record<string, unknown>> = {
  code: number;
  msg: string;
  data: T;
};

export class FeishuClient {
  private token?: TokenCache;

  constructor(private readonly params: FeishuClientParams) { }

  private async fetchAppAccessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) {
      return this.token.value;
    }
    const resp = await fetch(`${API_BASE}/auth/v3/app_access_token/internal/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: this.params.appId,
        app_secret: this.params.appSecret,
      }),
    });
    if (!resp.ok) {
      const payload = await resp.text();
      throw new Error(`Feishu token request failed: ${resp.status} ${payload}`);
    }
    const body = (await resp.json()) as { app_access_token: string; expire: number };
    const expiresAt = Date.now() + (body.expire - 60) * 1000;
    this.token = { value: body.app_access_token, expiresAt };
    return body.app_access_token;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<FeishuApiResponse<T>> {
    const token = await this.fetchAppAccessToken();
    const resp = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });
    if (!resp.ok) {
      const payload = await resp.text();
      throw new Error(`Feishu API ${path} failed: ${resp.status} ${payload}`);
    }
    const body = (await resp.json()) as FeishuApiResponse<T>;
    if (typeof body.code === "number" && body.code !== 0) {
      throw new Error(`Feishu API ${path} error: ${body.code} ${body.msg}`);
    }
    return body;
  }

  async sendMessage(params: {
    chatId: string;
    msgType: "text" | "post" | "interactive" | "image" | "file" | "audio" | "video";
    content: Record<string, unknown>;
    rootId?: string;
    parentId?: string;
  }) {
    return this.request<{ message_id: string }>("/im/v1/messages?receive_id_type=chat_id", {
      method: "POST",
      body: JSON.stringify({
        receive_id: params.chatId,
        msg_type: params.msgType,
        content: typeof params.content === "string" ? params.content : JSON.stringify(params.content),
        root_id: params.rootId,
        parent_id: params.parentId,
      }),
    });
  }

  async uploadImage(buffer: Buffer, filename: string) {
    const formData = new FormData();
    formData.append("image_type", "message");
    formData.append("image", new Blob([buffer]), filename);

    const token = await this.fetchAppAccessToken();
    const resp = await fetch(`${API_BASE}/im/v1/images`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    if (!resp.ok) {
      const payload = await resp.text();
      throw new Error(`Feishu image upload failed: ${resp.status} ${payload}`);
    }
    const body = (await resp.json()) as FeishuApiResponse<{ image_key: string }>;
    if (body.code !== 0) {
      throw new Error(`Feishu image upload error: ${body.code} ${body.msg}`);
    }
    return body.data.image_key;
  }

  async uploadFile(buffer: Buffer, filename: string, fileType: "opus" | "mp4" | "pdf" | "doc" | "xls" | "ppt" | "stream") {
    const formData = new FormData();
    formData.append("file_type", fileType);
    formData.append("file_name", filename);
    formData.append("file", new Blob([buffer]), filename);

    const token = await this.fetchAppAccessToken();
    const resp = await fetch(`${API_BASE}/im/v1/files`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    if (!resp.ok) {
      const payload = await resp.text();
      throw new Error(`Feishu file upload failed: ${resp.status} ${payload}`);
    }
    const body = (await resp.json()) as FeishuApiResponse<{ file_key: string }>;
    if (body.code !== 0) {
      throw new Error(`Feishu file upload error: ${body.code} ${body.msg}`);
    }
    return body.data.file_key;
  }

  async deleteMessage(messageId: string) {
    return this.request("/im/v1/messages/" + messageId, {
      method: "DELETE",
    });
  }

  async updateMessage(messageId: string, params: { msgType: string; content: string }) {
    return this.request("/im/v1/messages/" + messageId, {
      method: "PATCH",
      body: JSON.stringify({
        msg_type: params.msgType,
        content: params.content,
      }),
    });
  }

  async replyMessage(params: {
    chatId: string;
    messageId: string;
    content: Record<string, unknown>;
  }) {
    return this.request<{ message_id: string }>("/im/v1/reply", {
      method: "POST",
      body: JSON.stringify({
        chat_id: params.chatId,
        message_id: params.messageId,
        content: params.content,
      }),
    });
  }

  async addReaction(params: { chatId: string; messageId: string; emoji: string }) {
    return this.request("/im/v1/reactions", {
      method: "POST",
      body: JSON.stringify({
        chat_id: params.chatId,
        message_id: params.messageId,
        emoji: params.emoji,
      }),
    });
  }

  async removeReaction(params: { chatId: string; messageId: string; emoji: string }) {
    return this.request("/im/v1/reactions", {
      method: "DELETE",
      body: JSON.stringify({
        chat_id: params.chatId,
        message_id: params.messageId,
        emoji: params.emoji,
      }),
    });
  }

  async queryReadUsers(messageId: string) {
    return this.request("/im/v1/messages/" + messageId + "/read_users");
  }

  async fetchHistory(params: { chatId: string; pageSize?: number; pageToken?: string }) {
    const query = new URLSearchParams();
    query.set("chat_id", params.chatId);
    if (params.pageSize) query.set("page_size", String(params.pageSize));
    if (params.pageToken) query.set("page_token", params.pageToken);
    return this.request(`/im/v1/messages?${query.toString()}`);
  }

  signWebhook(payload: string, timestamp: string, nonce: string, token: string) {
    const elements = [token, timestamp, nonce, payload].sort().join("");
    return createHash("sha1").update(elements).digest("hex");
  }
}

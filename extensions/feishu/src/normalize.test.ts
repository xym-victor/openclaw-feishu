import { describe, expect, it } from "vitest";

import { normalizeFeishuEvent } from "./normalize.js";

describe("normalizeFeishuEvent", () => {
  it("normalizes text events with mentions", () => {
    const event = {
      eventType: "im.message.receive_v1",
      header: {
        event_id: "evt_1",
        event_type: "im.message.receive_v1",
        token: "token",
        create_time: "1600000000000",
      },
      event: {
        sender: {
          sender_id: {
            user_id: "user_1",
            open_id: "ou_1",
          },
          sender_type: "user",
          sender_name: "Alice",
        },
        message: {
          message_id: "om_1",
          root_id: "om_root",
          parent_id: "om_parent",
          chat_id: "oc_1",
          chat_type: "group",
          message_type: "text",
          content: JSON.stringify({ text: "hello" }),
          create_time: "1600000000000",
        },
        mentions: [
          {
            key: "@_user_1",
            id: {
              user_id: "user_2",
              open_id: "ou_2",
            },
          },
        ],
      },
    };

    const normalized = normalizeFeishuEvent(event);
    expect(normalized).not.toBeNull();
    expect(normalized?.chatId).toBe("oc_1");
    expect(normalized?.chatType).toBe("group");
    expect(normalized?.messageId).toBe("om_1");
    expect(normalized?.rootId).toBe("om_root");
    expect(normalized?.parentId).toBe("om_parent");
    expect(normalized?.senderId).toBe("ou_1");
    expect(normalized?.senderName).toBe("Alice");
    expect(normalized?.body).toBe(JSON.stringify({ text: "hello" }));
    expect(normalized?.mentions).toEqual(["@_user_1"]);
  });
});

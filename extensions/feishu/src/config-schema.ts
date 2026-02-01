import { z } from "zod";

export const feishuGroupConfigSchema = z
  .object({
    requireMention: z.boolean().optional(),
  })
  .strict();

export const feishuAccountSchema = z
  .object({
    enabled: z.boolean().optional(),
    appId: z.string().optional(),
    appSecret: z.string().optional(),
    mode: z.enum(["ws", "webhook"]).optional(),
    tenantKey: z.string().optional(),
    verificationToken: z.string().optional(),
    encryptKey: z.string().optional(),
    webhookPath: z.string().optional(),
    dmPolicy: z.enum(["pairing", "allowlist", "open", "disabled"]).optional(),
    allowFrom: z.array(z.string()).optional(),
    groupPolicy: z.enum(["allowlist", "open", "disabled"]).optional(),
    groups: z.record(z.string(), feishuGroupConfigSchema).optional(),
    thinkingThresholdMs: z.number().optional(),
  })
  .strict();

export const feishuBaseConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    appId: z.string().optional(),
    appSecret: z.string().optional(),
    mode: z.enum(["ws", "webhook"]).optional(),
    tenantKey: z.string().optional(),
    verificationToken: z.string().optional(),
    encryptKey: z.string().optional(),
    webhookPath: z.string().optional(),
    dmPolicy: z.enum(["pairing", "allowlist", "open", "disabled"]).optional(),
    allowFrom: z.array(z.string()).optional(),
    groupPolicy: z.enum(["allowlist", "open", "disabled"]).optional(),
    groups: z.record(z.string(), feishuGroupConfigSchema).optional(),
    accounts: z.record(z.string(), feishuAccountSchema).optional(),
    thinkingThresholdMs: z.number().optional(),
  })
  .strict();

export const FeishuConfigSchema = feishuBaseConfigSchema;

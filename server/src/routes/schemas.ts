// AI-assisted (Copilot): zod request schemas for auth endpoints.
import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export type LoginBody = z.infer<typeof loginSchema>;
export type RefreshBody = z.infer<typeof refreshSchema>;

export const earningSchema = z.object({
  amount: z.number().int().positive(),
  source: z.string().min(1).max(64),
});
export type EarningBody = z.infer<typeof earningSchema>;

import { z } from 'zod';
import { roleSchema } from './role.js';

/** GET /api/me. The server's view of the caller. Shared so client and server cannot drift. */
export const meResponseSchema = z.object({
  uid: z.string().min(1),
  role: roleSchema,
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/** The error envelope returned by every failing API response. */
export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
  }),
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

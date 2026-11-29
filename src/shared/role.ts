import { z } from 'zod';

/**
 * Roles. `hr`, `company` and `moderator` are granted only by an admin script
 * (`npm run grant-role`) that sets the `role` custom claim. Nobody can self-assign them.
 */
export const ROLES = ['candidate', 'hr', 'company', 'moderator'] as const;

export const roleSchema = z.enum(ROLES);

export type Role = z.infer<typeof roleSchema>;

export const DEFAULT_ROLE: Role = 'candidate';

/**
 * Derives the role from decoded ID-token claims.
 * A missing, malformed or unknown `role` claim means `candidate` (least privilege).
 */
export function roleFromClaims(claims: unknown): Role {
  if (typeof claims !== 'object' || claims === null) return DEFAULT_ROLE;
  if (!Object.hasOwn(claims, 'role')) return DEFAULT_ROLE;
  const parsed = roleSchema.safeParse((claims as Record<string, unknown>).role);
  return parsed.success ? parsed.data : DEFAULT_ROLE;
}

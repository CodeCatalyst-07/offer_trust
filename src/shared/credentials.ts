import { z } from 'zod';

/** Validation messages are written for people. They are shown in the sign-in error summary. */
export const MESSAGES = {
  emailRequired: 'Enter your email address',
  emailFormat: 'Enter an email address in the correct format, like name@example.com',
  passwordRequired: 'Enter your password',
  passwordLength: 'Password must be at least 8 characters',
} as const;

export const MIN_PASSWORD_LENGTH = 8;

/** An email address, trimmed. Shared by the sign-in form and the admin scripts. */
export const emailSchema = z
  .string()
  .trim()
  .min(1, MESSAGES.emailRequired)
  .pipe(z.email(MESSAGES.emailFormat));

/** Sign-in accepts any non-empty password. Rules are checked by the identity provider. */
export const signInSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, MESSAGES.passwordRequired),
});

/** Account creation applies a minimum length before the request leaves the browser. */
export const signUpSchema = z.strictObject({
  email: emailSchema,
  password: z
    .string()
    .min(1, MESSAGES.passwordRequired)
    .min(MIN_PASSWORD_LENGTH, MESSAGES.passwordLength),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;

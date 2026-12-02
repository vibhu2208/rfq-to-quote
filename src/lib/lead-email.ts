import { z } from "zod";

const optionalEmailSchema = z.union([
  z.string().trim().email("Enter a valid email address"),
  z.literal(""),
]);

export function leadEmailFieldError(value: string): string | null {
  const email = String(value ?? "").trim();
  if (!email) return null;
  const parsed = optionalEmailSchema.safeParse(email);
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? "Enter a valid email address";
  }
  return null;
}

export function leadEmailZodOptional() {
  return z.string().optional().default("").superRefine((val, ctx) => {
    const err = leadEmailFieldError(val);
    if (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: err, path: [] });
    }
  });
}
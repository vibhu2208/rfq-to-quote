import { z } from "zod";
import { leadEmailFieldError } from "@/lib/lead-email";
import { leadPhoneFieldError } from "@/lib/lead-phone";
import { contactRequiresPhoneOrEmail } from "@/lib/telemarketing/validation";

export const publicRfqSubmitSchema = z
  .object({
    company: z.string().optional().default(""),
    contactName: z.string().min(1, "Contact name is required"),
    email: z.string().optional().default(""),
    phone: z.string().optional().default(""),
    productNeeded: z.string().min(1, "Please describe what you need"),
    quantity: z.string().optional().default(""),
    notes: z.string().optional().default(""),
  })
  .superRefine((data, ctx) => {
    const email = String(data.email ?? "").trim();
    const phone = String(data.phone ?? "").trim();
    if (email) {
      const emailErr = leadEmailFieldError(email);
      if (emailErr) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: emailErr, path: ["email"] });
      }
    }
    if (phone) {
      const phoneErr = leadPhoneFieldError(phone);
      if (phoneErr) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: phoneErr, path: ["phone"] });
      }
    }
    if (!contactRequiresPhoneOrEmail(phone, email)) {
      const message = "Enter a phone number or email address";
      ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["email"] });
      ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["phone"] });
    }
  });

export type PublicRfqSubmitInput = z.infer<typeof publicRfqSubmitSchema>;
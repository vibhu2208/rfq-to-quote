import { Prisma } from "@prisma/client";

export function isProformaGstNumberUniqueViolation(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return false;
  }
  const target = err.meta?.target;
  if (!Array.isArray(target)) return false;
  return target.includes("number") && target.includes("gstRegistrationId");
}
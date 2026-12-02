import { prisma } from "@/lib/prisma";
import type { ProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";

export async function persistRfqProductSelections(
  rfqId: string,
  productSelections: ProductSelectionsPayload
): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "Rfq"
    SET "productSelections" = ${JSON.stringify(productSelections)}::jsonb,
        "updatedAt" = NOW()
    WHERE id = ${rfqId}
  `;
}
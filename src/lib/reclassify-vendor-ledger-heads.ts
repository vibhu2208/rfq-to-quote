import { prisma } from "@/lib/prisma";
import { classifyVendorLedgerHead } from "@/lib/vendor-ledger-head";

const BATCH = 250;

/** Non-destructive: set isLedgerHead from name patterns (no deletes). */
export async function reclassifyVendorLedgerHeads() {
  const vendors = await prisma.vendor.findMany({
    select: { id: true, name: true, isLedgerHead: true },
  });
  const toFlag: string[] = [];
  const toClear: string[] = [];
  for (const vendor of vendors) {
    const flag = classifyVendorLedgerHead(vendor.name);
    if (flag && !vendor.isLedgerHead) toFlag.push(vendor.id);
    if (!flag && vendor.isLedgerHead) toClear.push(vendor.id);
  }

  for (let i = 0; i < toFlag.length; i += BATCH) {
    const ids = toFlag.slice(i, i + BATCH);
    await prisma.vendor.updateMany({
      where: { id: { in: ids } },
      data: { isLedgerHead: true },
    });
  }
  for (let i = 0; i < toClear.length; i += BATCH) {
    const ids = toClear.slice(i, i + BATCH);
    await prisma.vendor.updateMany({
      where: { id: { in: ids } },
      data: { isLedgerHead: false },
    });
  }

  return { flagged: toFlag.length, cleared: toClear.length, scanned: vendors.length };
}
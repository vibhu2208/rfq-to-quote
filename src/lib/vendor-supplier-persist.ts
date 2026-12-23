import type { Prisma } from "@prisma/client";
import { getDefaultOrgContext } from "@/lib/accounting/context";
import { getStateCode } from "@/lib/accounting/states";
import {
  normalizeVendorSupplierInput,
  supplierFieldsProvided,
  type VendorSupplierInput,
  type VendorSupplierSnapshot,
} from "@/lib/vendor-supplier-fields";

async function upsertBillingAddress(
  tx: Prisma.TransactionClient,
  partyId: string,
  supplier: VendorSupplierSnapshot
) {
  const stateCode =
    (supplier.state ? getStateCode(supplier.state) : null) ||
    (supplier.gstin.length >= 2 ? supplier.gstin.slice(0, 2) : "") ||
    "";

  const existing = await tx.address.findFirst({
    where: { partyId, type: "BILLING" },
    orderBy: { createdAt: "asc" },
  });

  const addressLine1 = supplier.addressLine1 || existing?.addressLine1 || "—";
  const city = supplier.city || existing?.city || "";
  const state = supplier.state || existing?.state || "";

  if (!existing && !supplier.addressLine1 && !supplier.city && !supplier.state) {
    return;
  }

  const data = {
    addressLine1,
    addressLine2: existing?.addressLine2 ?? null,
    city,
    state,
    stateCode: stateCode || existing?.stateCode || "",
    postalCode: existing?.postalCode || "",
    isDefault: true,
  };

  if (existing) {
    await tx.address.update({ where: { id: existing.id }, data });
  } else {
    await tx.address.create({
      data: {
        partyId,
        type: "BILLING",
        label: "Billing",
        countryCode: "IN",
        ...data,
      },
    });
  }
}

async function ensureVendorPartyId(
  tx: Prisma.TransactionClient,
  vendor: {
    id: string;
    partyId: string | null;
    name: string;
    email: string | null;
    phone: string | null;
  },
  supplier: VendorSupplierSnapshot
): Promise<string | null> {
  if (vendor.partyId) return vendor.partyId;
  if (!supplierFieldsProvided(supplier)) return null;

  const ctx = await getDefaultOrgContext();
  const count = await tx.party.count({
    where: { organisationId: ctx.organisationId },
  });
  const party = await tx.party.create({
    data: {
      organisationId: ctx.organisationId,
      code: `V-${String(count + 1).padStart(4, "0")}`,
      type: "CUSTOMER",
      legalName: vendor.name,
      email: vendor.email,
      phone: vendor.phone,
      isVendor: true,
      gstin: supplier.gstin || null,
      pan: supplier.pan || null,
    },
  });
  await tx.vendor.update({
    where: { id: vendor.id },
    data: { partyId: party.id },
  });
  return party.id;
}

/** Persist GSTIN/PAN/address on the vendor's linked client (Party) master row. */
export async function persistVendorSupplierFields(
  tx: Prisma.TransactionClient,
  vendor: {
    id: string;
    partyId: string | null;
    name: string;
    email: string | null;
    phone: string | null;
  },
  raw: VendorSupplierInput
) {
  const supplier = normalizeVendorSupplierInput(raw);
  const partyId = await ensureVendorPartyId(tx, vendor, supplier);
  if (!partyId) return;

  await tx.party.update({
    where: { id: partyId },
    data: {
      gstin: supplier.gstin || null,
      pan: supplier.pan || null,
      placeOfSupplyCode:
        supplier.gstin.length >= 2 ? supplier.gstin.slice(0, 2) : undefined,
    },
  });

  await upsertBillingAddress(tx, partyId, supplier);
}
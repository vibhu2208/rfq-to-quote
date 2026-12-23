import { prisma } from "@/lib/prisma";
import {
  normalizeVendorCategory,
  resolveVendorCategoryId,
  type VendorInput,
} from "@/lib/vendor-schema";
import { normalizeVendorContactPrimaries } from "@/lib/vendor-form-validation";
import { classifyVendorLedgerHead } from "@/lib/vendor-ledger-head";
import { normalizeVendorSupplierInput } from "@/lib/vendor-supplier-fields";
import { persistVendorSupplierFields } from "@/lib/vendor-supplier-persist";

const vendorInclude = {
  categories: { orderBy: [{ category: "asc" as const }, { subcategory: "asc" as const }] },
  contacts: {
    orderBy: [{ isPrimary: "desc" as const }, { name: "asc" as const }],
    include: { vendorCategory: true },
  },
  productHistory: { orderBy: { lastQuotedAt: "desc" as const } },
};

function contactRows(
  contacts: VendorInput["contacts"],
  categories: Array<{ id: string; category: string; subcategory: string }>
) {
  const rows = contacts.filter(
    (contact) => contact.name || contact.email || contact.phone
  );
  return normalizeVendorContactPrimaries(rows).map((contact) => ({
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    role: contact.role,
    isPrimary: contact.isPrimary,
    vendorCategoryId: resolveVendorCategoryId(contact, categories),
  }));
}

export async function createVendorWithRelations(data: VendorInput) {
  return prisma.$transaction(async (tx) => {
    const vendor = await tx.vendor.create({
      data: {
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        whatsappId: data.whatsappId || null,
        preferredChannel: data.preferredChannel,
        active: data.active,
        isLedgerHead: classifyVendorLedgerHead(data.name),
        categories: {
          create: data.categories.map((category) => ({
            category: normalizeVendorCategory(category.category),
            subcategory: String(category.subcategory || "").trim(),
            keywords: category.keywords,
          })),
        },
      },
      include: { categories: true },
    });

    const contacts = contactRows(data.contacts, vendor.categories);
    if (contacts.length > 0) {
      await tx.vendorContact.createMany({
        data: contacts.map((contact) => ({
          vendorId: vendor.id,
          ...contact,
        })),
      });
    }

    await persistVendorSupplierFields(
      tx,
      {
        id: vendor.id,
        partyId: null,
        name: vendor.name,
        email: vendor.email,
        phone: vendor.phone,
      },
      normalizeVendorSupplierInput(data)
    );

    return tx.vendor.findUniqueOrThrow({
      where: { id: vendor.id },
      include: vendorDetailInclude,
    });
  });
}

const vendorDetailInclude = {
  ...vendorInclude,
  party: {
    select: {
      code: true,
      gstin: true,
      pan: true,
      remarks: true,
      addresses: {
        where: { type: "BILLING" as const },
        orderBy: [{ isDefault: "desc" as const }, { createdAt: "asc" as const }],
        take: 1,
        select: { city: true, state: true, addressLine1: true },
      },
    },
  },
};

export async function replaceVendorWithRelations(id: string, data: VendorInput) {
  return prisma.$transaction(async (tx) => {
    await tx.vendorContact.deleteMany({ where: { vendorId: id } });
    await tx.vendorCategory.deleteMany({ where: { vendorId: id } });

    const vendor = await tx.vendor.update({
      where: { id },
      data: {
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        whatsappId: data.whatsappId || null,
        preferredChannel: data.preferredChannel,
        active: data.active,
        isLedgerHead: classifyVendorLedgerHead(data.name),
        categories: {
          create: data.categories.map((category) => ({
            category: normalizeVendorCategory(category.category),
            subcategory: String(category.subcategory || "").trim(),
            keywords: category.keywords,
          })),
        },
      },
      include: { categories: true },
    });

    const contacts = contactRows(data.contacts, vendor.categories);
    if (contacts.length > 0) {
      await tx.vendorContact.createMany({
        data: contacts.map((contact) => ({
          vendorId: vendor.id,
          ...contact,
        })),
      });
    }

    const linked = await tx.vendor.findUniqueOrThrow({
      where: { id: vendor.id },
      select: { id: true, partyId: true, name: true, email: true, phone: true },
    });
    await persistVendorSupplierFields(
      tx,
      linked,
      normalizeVendorSupplierInput(data)
    );

    return tx.vendor.findUniqueOrThrow({
      where: { id: vendor.id },
      include: vendorDetailInclude,
    });
  });
}

export { vendorInclude };

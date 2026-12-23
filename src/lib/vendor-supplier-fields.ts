import {
  clientGstinFieldError,
  clientPanFieldError,
} from "@/lib/client-form-validation";
import { trimContactField } from "@/lib/vendor-poc-mapping";

export type VendorSupplierInput = {
  gstin?: string;
  pan?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
};

export type VendorSupplierSnapshot = {
  gstin: string;
  pan: string;
  addressLine1: string;
  city: string;
  state: string;
};

const emptySupplierSnapshot = (): VendorSupplierSnapshot => ({
  gstin: "",
  pan: "",
  addressLine1: "",
  city: "",
  state: "",
});

export function normalizeVendorSupplierInput(
  input: VendorSupplierInput
): VendorSupplierSnapshot {
  const gstin = String(input.gstin ?? "").trim().toUpperCase();
  const pan = String(input.pan ?? "").trim().toUpperCase();
  return {
    gstin,
    pan,
    addressLine1: String(input.addressLine1 ?? "").trim(),
    city: String(input.city ?? "").trim(),
    state: String(input.state ?? "").trim(),
  };
}

export function vendorSupplierFieldErrors(
  supplier: VendorSupplierSnapshot
): Record<string, string> {
  const errors: Record<string, string> = {};
  const gstinErr = clientGstinFieldError(supplier.gstin);
  if (gstinErr) errors.gstin = gstinErr;
  const panErr = clientPanFieldError(supplier.pan);
  if (panErr) errors.pan = panErr;
  return errors;
}

export function supplierFieldsProvided(supplier: VendorSupplierSnapshot): boolean {
  return Boolean(
    supplier.gstin ||
      supplier.pan ||
      supplier.addressLine1 ||
      supplier.city ||
      supplier.state
  );
}

export function supplierSnapshotFromParty(party: {
  gstin?: string | null;
  pan?: string | null;
  addresses?: Array<{
    addressLine1?: string | null;
    city?: string | null;
    state?: string | null;
    type?: string | null;
    isDefault?: boolean | null;
  }> | null;
} | null | undefined): VendorSupplierSnapshot {
  if (!party) return emptySupplierSnapshot();
  const billing =
    party.addresses?.find((a) => a.type === "BILLING" && a.isDefault) ||
    party.addresses?.find((a) => a.type === "BILLING") ||
    party.addresses?.[0] ||
    null;
  return {
    gstin: trimContactField(party.gstin),
    pan: trimContactField(party.pan),
    addressLine1: trimContactField(billing?.addressLine1),
    city: trimContactField(billing?.city),
    state: trimContactField(billing?.state),
  };
}

const partySupplierInclude = {
  select: {
    id: true,
    gstin: true,
    pan: true,
    addresses: {
      where: { type: "BILLING" as const },
      orderBy: [{ isDefault: "desc" as const }, { createdAt: "asc" as const }],
      take: 1,
      select: {
        type: true,
        isDefault: true,
        addressLine1: true,
        city: true,
        state: true,
      },
    },
  },
};

export { partySupplierInclude };
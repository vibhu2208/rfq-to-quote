import {
  trimContactField,
  type VendorPocContact,
  type VendorPocShape,
} from "@/lib/vendor-poc-mapping";

export type VendorDisplayContact = VendorPocContact & {
  role?: string | null;
  isPrimary?: boolean;
};

function contactHasVisibleField(contact: VendorDisplayContact): boolean {
  return Boolean(
    trimContactField(contact.name) ||
      trimContactField(contact.email) ||
      trimContactField(contact.phone) ||
      trimContactField(contact.role)
  );
}

/** At most one `isPrimary`; keeps the first marked primary, clears the rest. */
export function normalizeDisplayContactPrimaries<
  T extends { isPrimary?: boolean },
>(contacts: T[]): Array<T & { isPrimary: boolean }> {
  let primaryKept = false;
  return contacts.map((contact) => {
    const wantsPrimary = Boolean(contact.isPrimary);
    if (wantsPrimary && !primaryKept) {
      primaryKept = true;
      return { ...contact, isPrimary: true };
    }
    return { ...contact, isPrimary: false };
  });
}

/** Omits blank POC rows and normalizes primary flags for list/detail display. */
export function visibleVendorContacts<T extends VendorDisplayContact>(
  contacts: T[] | undefined | null
): Array<T & { isPrimary: boolean }> {
  const filtered = (contacts ?? []).filter(contactHasVisibleField);
  return normalizeDisplayContactPrimaries(filtered);
}

export function countVendorPocs(contacts: VendorDisplayContact[] | undefined | null): number {
  return visibleVendorContacts(contacts).length;
}

export function resolveVendorDisplayContact(
  vendor: VendorPocShape & { contacts?: VendorDisplayContact[] | null }
): { phone: string; email: string } {
  const visible = visibleVendorContacts(vendor.contacts);
  const vendorPhone = trimContactField(vendor.phone);
  const vendorEmail = trimContactField(vendor.email);

  if (vendorPhone) {
    return { phone: vendorPhone, email: vendorEmail };
  }

  for (const contact of visible) {
    const cPhone = trimContactField(contact.phone);
    const cEmail = trimContactField(contact.email);
    if (cPhone) {
      return { phone: cPhone, email: cEmail || vendorEmail };
    }
  }

  for (const contact of visible) {
    const cEmail = trimContactField(contact.email);
    if (cEmail) {
      return { phone: "", email: cEmail };
    }
  }

  if (vendorEmail) {
    return { phone: "", email: vendorEmail };
  }

  return { phone: "", email: "" };
}
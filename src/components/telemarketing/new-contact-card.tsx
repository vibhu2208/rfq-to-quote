"use client";

import { Trash2 } from "lucide-react";
import { ModalField, modalFieldClass } from "@/components/telemarketing/telemarketing-modal";
import {
  telemarketingNewContactRowFieldErrors,
  type TelemarketingNewContactRowFieldErrors,
} from "@/lib/telemarketing/new-contact-validation";
import { useCrmPermissions } from "@/lib/access/client";

export type NewContactDraft = {
  name: string;
  company: string;
  role: string;
  phone: string;
  email: string;
  assignedToUserId: string;
};

export const EMPTY_NEW_CONTACT: NewContactDraft = {
  name: "",
  company: "",
  role: "",
  phone: "",
  email: "",
  assignedToUserId: "",
};

type UserRef = { id: string; name: string; email: string };

export function NewContactCard({
  index,
  total,
  value,
  users,
  error,
  fieldErrors: fieldErrorsProp,
  onChange,
  onRemove,
}: {
  index: number;
  total: number;
  value: NewContactDraft;
  users: UserRef[];
  error?: string;
  fieldErrors?: TelemarketingNewContactRowFieldErrors;
  onChange: (field: keyof NewContactDraft, next: string) => void;
  onRemove?: () => void;
}) {
  const perms = useCrmPermissions();
  const fieldErrors = fieldErrorsProp ?? telemarketingNewContactRowFieldErrors(value);
  const field = (key: "name" | "company" | "role" | "phone" | "email", label: string, extra?: { type?: string; inputMode?: "tel" | "email"; placeholder?: string }) => {
    const err =
      key === "name" || key === "phone" || key === "email" ? fieldErrors[key] : undefined;
    return (
      <ModalField label={label} error={err}>
        <input
          className={`${modalFieldClass} ${err ? "border-rose-400 focus:border-rose-400 focus:ring-rose-200" : ""}`}
          value={value[key]}
          type={extra?.type}
          inputMode={extra?.inputMode}
          placeholder={extra?.placeholder}
          aria-invalid={err ? true : undefined}
          autoFocus={key === "name" && index === total - 1}
          onChange={(e) => onChange(key, e.target.value)}
        />
      </ModalField>
    );
  };

  return (
    <fieldset className="rounded-xl border border-dark-primary/8 bg-white p-3.5">
      {total > 1 ? (
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold text-dark-primary">Contact {index + 1}</p>
          {onRemove ? (
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove contact ${index + 1}`}
              className="rounded-md p-1 text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="mb-2 rounded-md bg-rose-50 px-2.5 py-1.5 text-[12px] text-rose-700">{error}</p>
      ) : null}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {field("name", "Name", { placeholder: "Contact person" })}
        {field("company", "Company")}
        {field("role", "Role / board")}
        {perms.canAssignTelemarketing ? (
          <ModalField label="Assign to">
            <select
              className={modalFieldClass}
              value={value.assignedToUserId}
              onChange={(e) => onChange("assignedToUserId", e.target.value)}
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name || u.email}
                </option>
              ))}
            </select>
          </ModalField>
        ) : null}
        {field("phone", "Phone", { inputMode: "tel", placeholder: "10-digit mobile" })}
        {field("email", "Email", { type: "email", inputMode: "email", placeholder: "name@company.com" })}
      </div>
    </fieldset>
  );
}

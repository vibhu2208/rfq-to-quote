"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type OrgUser = {
  id: string;
  name: string;
  email: string;
  status: string;
  roles: string[];
};

const ROLE_OPTIONS = [
  { value: "OWNER", label: "Owner" },
  { value: "MANAGER", label: "Manager" },
  { value: "SALES_REP", label: "Sales rep" },
];

export function AdminUsersWorkbench() {
  const [items, setItems] = useState<OrgUser[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleCode, setRoleCode] = useState("SALES_REP");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/users");
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not load users");
      return;
    }
    setItems(data.items || []);
    setError("");
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void fetch("/api/admin/users", { signal: ac.signal })
      .then(async (res) => {
        const data = await res.json();
        if (ac.signal.aborted) return;
        if (!res.ok) {
          setError(data.error || "Could not load users");
          return;
        }
        setItems(data.items || []);
        setError("");
      })
      .catch(() => {
        if (!ac.signal.aborted) setError("Could not load users");
      });
    return () => ac.abort();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, roleCode }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Could not create user");
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    setRoleCode("SALES_REP");
    await load();
  }

  async function patchUser(id: string, body: Record<string, string>) {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Could not update user");
      return;
    }
    await load();
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => void onCreate(e)}
        className="grid gap-3 rounded-xl bg-white/80 p-4 shadow-[0_4px_16px_rgba(11,43,38,0.06)] sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="text-xs text-mid-green">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
          />
        </label>
        <label className="text-xs text-mid-green">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
          />
        </label>
        <label className="text-xs text-mid-green">
          Temporary password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
          />
        </label>
        <label className="text-xs text-mid-green">
          Role
          <select
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={busy}
            className="h-9 rounded-full bg-dark-primary px-4 text-sm font-medium text-background disabled:opacity-50"
          >
            Create user
          </button>
        </div>
      </form>

      {error ? <p className="text-sm text-red-800">{error}</p> : null}

      <div className="overflow-x-auto rounded-xl bg-white/80 shadow-[0_4px_16px_rgba(11,43,38,0.06)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-light-green/20 text-xs uppercase text-mid-green">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((user) => {
              const crmRole =
                user.roles.find((code) =>
                  ROLE_OPTIONS.some((opt) => opt.value === code)
                ) || "SALES_REP";
              return (
                <tr key={user.id} className="border-t border-light-green/15">
                  <td className="px-3 py-2">{user.name}</td>
                  <td className="px-3 py-2">{user.email}</td>
                  <td className="px-3 py-2">
                    <select
                      value={crmRole}
                      disabled={busy}
                      onChange={(e) =>
                        void patchUser(user.id, { roleCode: e.target.value })
                      }
                      className="h-8 rounded-lg bg-dark-secondary/[0.05] px-2 text-sm"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">{user.status}</td>
                  <td className="px-3 py-2">
                    {user.status === "ACTIVE" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void patchUser(user.id, { status: "SUSPENDED" })
                        }
                        className="text-sm text-red-800 hover:underline disabled:opacity-50"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void patchUser(user.id, { status: "ACTIVE" })
                        }
                        className="text-sm text-mid-green hover:underline disabled:opacity-50"
                      >
                        Reactivate
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useState } from "react";
import type {
  AssignmentRuleListItem,
  AssignmentRulesPageUser,
} from "@/lib/leads/assignment-rules-page-data";
import {
  assignmentRuleCanSave,
  assignmentRuleFieldErrors,
  type AssignmentRuleTouched,
} from "@/lib/leads/assignment-rule-validation";

type Props = {
  initialRules: AssignmentRuleListItem[];
  initialUsers: AssignmentRulesPageUser[];
};

export function AssignmentRulesWorkbench({ initialRules, initialUsers }: Props) {
  const [rules, setRules] = useState(initialRules);
  const [users] = useState(initialUsers);
  const [name, setName] = useState("");
  const [type, setType] = useState("ROUND_ROBIN");
  const [userIds, setUserIds] = useState<string[]>([]);
  const [keywords, setKeywords] = useState("");
  const [states, setStates] = useState("");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState<AssignmentRuleTouched>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const draft = { name, userIds };
  const fieldErrors = assignmentRuleFieldErrors(draft, {
    touched,
    submitAttempted,
  });
  const canSave = assignmentRuleCanSave(draft);

  const load = useCallback(async () => {
    const res = await fetch("/api/leads/assignment-rules/bootstrap");
    const data = await res.json();
    setRules(Array.isArray(data.rules) ? data.rules : []);
  }, []);

  async function createRule() {
    setSubmitAttempted(true);
    if (!assignmentRuleCanSave({ name, userIds })) return;
    setBusy(true);
    try {
      await fetch("/api/leads/assignment-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          config: {
            userIds,
            categoryKeywords: keywords
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            states: states
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          },
        }),
      });
      setName("");
      setKeywords("");
      setStates("");
      setUserIds([]);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function removeRule(id: string) {
    await fetch(`/api/leads/assignment-rules?id=${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <>
      <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
        <h2 className="text-sm font-semibold">Create rule</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <label htmlFor="assignment-rule-name" className="sr-only">
              Rule name
            </label>
            <input
              id="assignment-rule-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              placeholder="Rule name"
              aria-invalid={fieldErrors.name ? true : undefined}
              className="h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
            />
            {fieldErrors.name ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="assignment-rule-type" className="sr-only">
              Rule type
            </label>
            <select
              id="assignment-rule-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-label="Rule type"
              className="h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
            >
              <option value="ROUND_ROBIN">Round robin</option>
              <option value="CATEGORY">By category</option>
              <option value="GEOGRAPHY">By geography</option>
              <option value="WORKLOAD">By workload</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <p className="mb-1 text-xs text-mid-green">Assignees</p>
            <div
              className="flex flex-wrap gap-2"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setTouched((t) => ({ ...t, assignees: true }));
                }
              }}
            >
              {users.map((u) => (
                <label key={u.id} className="inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={userIds.includes(u.id)}
                    onChange={(e) => {
                      setUserIds((prev) =>
                        e.target.checked
                          ? [...prev, u.id]
                          : prev.filter((id) => id !== u.id)
                      );
                    }}
                  />
                  {u.name || u.email}
                </label>
              ))}
            </div>
            {fieldErrors.assignees ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.assignees}</p>
            ) : null}
          </div>
          {type === "CATEGORY" ? (
            <input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Category keywords (comma-separated)"
              className="h-9 rounded-lg bg-dark-secondary/[0.05] px-3 text-sm md:col-span-2"
            />
          ) : null}
          {type === "GEOGRAPHY" ? (
            <input
              value={states}
              onChange={(e) => setStates(e.target.value)}
              placeholder="States (comma-separated)"
              className="h-9 rounded-lg bg-dark-secondary/[0.05] px-3 text-sm md:col-span-2"
            />
          ) : null}
        </div>
        <button
          type="button"
          disabled={busy || !canSave}
          onClick={() => void createRule()}
          className="mt-3 rounded-full bg-mid-green px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Save rule
        </button>
      </section>

      <div className="overflow-hidden rounded-xl border border-dark-primary/8 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-dark-secondary/[0.04] text-xs uppercase text-mid-green">
            <tr>
              <th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Priority</th>
              <th className="px-3 py-2 text-left">Users</th>
              <th className="px-3 py-2 text-left">Active</th>
              <th className="px-3 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <tr key={rule.id} className="border-t border-dark-primary/5">
                <td className="px-3 py-2">{rule.name}</td>
                <td className="px-3 py-2">{rule.type}</td>
                <td className="px-3 py-2">{rule.priority}</td>
                <td className="px-3 py-2">
                  {(rule.config?.userIds || []).length}
                </td>
                <td className="px-3 py-2">{rule.active ? "Yes" : "No"}</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => void removeRule(rule.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {!rules.length ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-mid-green">
                  No assignment rules yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
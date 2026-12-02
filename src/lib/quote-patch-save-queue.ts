import {
  buildQuotePatchEnvelope,
  diffQuoteSavePayload,
  mergeQuotePatchAcknowledgement,
  type QuotePatchAckContext,
} from "@/lib/quote-save-patch";

/** Debounced PATCH delay for quote editor autosave. */
export const QUOTE_AUTOSAVE_DEBOUNCE_MS = 500;

export type QuotePatchSaveResult =
  | { ok: true; updatedAt?: string; saved: Record<string, unknown> }
  | { ok: false; status: number; error?: string; serverUpdatedAt?: string };

export type ExecuteQuotePatchDeps = {
  acknowledged: Record<string, unknown>;
  current: Record<string, unknown>;
  defaultPaymentTerms?: string;
  patch: (
    body: Record<string, unknown>,
    fieldBases: Record<string, unknown>,
    commercialFieldBases?: Record<string, string | undefined>
  ) => Promise<QuotePatchSaveResult>;
  onPatchAcknowledged?: (context: QuotePatchAckContext) => void;
};

/**
 * Send one quote PATCH for the diff between acknowledged and current payloads.
 * Returns the next acknowledgement baseline on success.
 */
export async function executeQuotePatch(
  deps: ExecuteQuotePatchDeps
): Promise<
  | { ok: true; nextAck: Record<string, unknown> }
  | { ok: false; status?: number; error?: string }
> {
  const patch = diffQuoteSavePayload(deps.acknowledged, deps.current);
  if (!patch || Object.keys(patch).length === 0) {
    return { ok: true, nextAck: deps.acknowledged };
  }

  const { fieldBases, commercialFieldBases } = buildQuotePatchEnvelope(
    deps.acknowledged,
    patch,
    deps.defaultPaymentTerms
  );
  const sentValues = { ...patch };

  const result = await deps.patch(patch, fieldBases, commercialFieldBases);
  if (!result.ok) {
    return {
      ok: false,
      status: result.status,
      error: result.error,
    };
  }

  const serverSaved =
    result.saved && typeof result.saved === "object" ? result.saved : undefined;
  deps.onPatchAcknowledged?.({
    sent: sentValues,
    serverSaved,
    commercialFieldBases,
    acknowledged: deps.acknowledged,
  });
  const nextAck = mergeQuotePatchAcknowledgement(
    deps.acknowledged,
    sentValues,
    deps.current,
    serverSaved
  );
  return { ok: true, nextAck };
}
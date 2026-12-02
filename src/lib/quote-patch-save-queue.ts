import {
  buildQuotePatchEnvelope,
  diffQuoteSavePayload,
  mergeQuotePatchAcknowledgement,
  type QuotePatchAckContext,
} from "@/lib/quote-save-patch";

export const QUOTE_AUTOSAVE_DEBOUNCE_MS = 400;

export type QuotePatchSaveResult =
  | { ok: true; updatedAt?: string; saved: Record<string, unknown> }
  | { ok: false; status: number; error?: string; serverUpdatedAt?: string };

export type QuotePatchSaveQueueDeps = {
  quoteId: () => string | undefined;
  buildPayload: () => Record<string, unknown>;
  getAcknowledgedBaseline: () => Record<string, unknown> | null;
  setAcknowledgedBaseline: (value: Record<string, unknown>) => void;
  patch: (
    body: Record<string, unknown>,
    fieldBases: Record<string, unknown>,
    commercialFieldBases?: Record<string, string | undefined>
  ) => Promise<QuotePatchSaveResult>;
  defaultPaymentTerms?: () => string | undefined;
  onExternalConflict?: (message: string) => void;
  onPatchError?: (message?: string) => void;
  onInFlightChange?: (inFlight: boolean) => void;
  /** Sync editor state from server-merged PATCH responses before advancing the ack baseline. */
  onPatchAcknowledged?: (context: QuotePatchAckContext) => void;
};

/**
 * Coalesced quote PATCH autosave: at most one request in flight; when it
 * completes, if the editor is still dirty versus the last ack, send one PATCH
 * with all current dirty fields (latest values from buildPayload).
 */
export class QuotePatchSaveQueue {
  private inFlight: Promise<boolean> | null = null;
  private drainPromise: Promise<boolean> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private flushAfterInFlight = false;
  /** Merges scalar keys; termsText always replaced with the latest composed terms. */
  private pendingPatch: Record<string, unknown> | null = null;
  constructor(private readonly deps: QuotePatchSaveQueueDeps) {}

  get isInFlight(): boolean {
    return this.inFlight != null;
  }

  scheduleDebounced(ms = QUOTE_AUTOSAVE_DEBOUNCE_MS): void {
    this.mergePendingPatch();
    if (this.inFlight) {
      this.flushAfterInFlight = true;
      this.cancelDebounce();
      void this.enqueue();
      return;
    }
    if (this.debounceTimer != null) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.flushNow();
    }, ms);
  }

  cancelDebounce(): void {
    if (this.debounceTimer != null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  /** Flush immediately (blur, preview, navigation). */
  flushNow(): Promise<boolean> {
    this.cancelDebounce();
    return this.enqueue();
  }

  /** Wait until there is no dirty state and nothing in flight. */
  async waitUntilClean(): Promise<boolean> {
    const dirty = this.isDirty();
    if (!dirty && !this.inFlight) return true;
    return this.enqueue();
  }

  enqueue(): Promise<boolean> {
    if (!this.drainPromise) {
      this.drainPromise = this.drain();
    }
    return this.drainPromise;
  }

  private mergePendingPatch(): void {
    const ack = this.deps.getAcknowledgedBaseline();
    if (!ack) return;
    const current = this.deps.buildPayload();
    const patch = diffQuoteSavePayload(ack, current);
    if (!patch || Object.keys(patch).length === 0) return;
    if (!this.pendingPatch) {
      this.pendingPatch = { ...patch };
      return;
    }
    for (const key of Object.keys(patch)) {
      if (key === "termsText") {
        this.pendingPatch.termsText = patch.termsText;
      } else {
        this.pendingPatch[key] = patch[key];
      }
    }
  }

  private clearPendingIfAcked(acknowledged: Record<string, unknown>): void {
    if (!this.pendingPatch) return;
    const current = this.deps.buildPayload();
    const stillDirty = diffQuoteSavePayload(acknowledged, current);
    if (!stillDirty || Object.keys(stillDirty).length === 0) {
      this.pendingPatch = null;
    }
  }

  private isDirty(): boolean {
    const ack = this.deps.getAcknowledgedBaseline();
    if (!ack) return false;
    const current = this.deps.buildPayload();
    const patch = diffQuoteSavePayload(ack, current);
    return patch != null && Object.keys(patch).length > 0;
  }

  private setInFlight(active: boolean) {
    this.deps.onInFlightChange?.(active);
  }

  private async drain(): Promise<boolean> {
    let lastOk = true;
    try {
      for (;;) {
        const quoteId = this.deps.quoteId();
        const acknowledged = this.deps.getAcknowledgedBaseline();
        if (!quoteId || !acknowledged) break;

        const current = this.deps.buildPayload();
        this.mergePendingPatch();
        const patch = diffQuoteSavePayload(acknowledged, current);
        if (!patch || Object.keys(patch).length === 0) {
          if (this.flushAfterInFlight) {
            this.flushAfterInFlight = false;
            continue;
          }
          this.flushAfterInFlight = false;
          break;
        }

        if (this.inFlight) {
          lastOk = await this.inFlight;
          if (!lastOk) break;
          continue;
        }

        this.setInFlight(true);
        const latestBeforeSend = this.deps.buildPayload();
        const patchToSend = diffQuoteSavePayload(acknowledged, latestBeforeSend);
        if (!patchToSend || Object.keys(patchToSend).length === 0) {
          this.setInFlight(false);
          this.flushAfterInFlight = false;
          break;
        }
        const { fieldBases, commercialFieldBases } = buildQuotePatchEnvelope(
          acknowledged,
          patchToSend,
          this.deps.defaultPaymentTerms?.()
        );
        const sentValues = { ...patchToSend };

        const flight = this.sendOnce(
          patchToSend,
          fieldBases,
          commercialFieldBases,
          sentValues,
          acknowledged
        );
        this.inFlight = flight;
        lastOk = await flight;
        this.inFlight = null;
        this.setInFlight(false);
        if (this.flushAfterInFlight) {
          this.flushAfterInFlight = false;
        }

        if (!lastOk) break;
      }
    } finally {
      this.drainPromise = null;
    }
    return lastOk;
  }

  private async sendOnce(
    patch: Record<string, unknown>,
    fieldBases: Record<string, unknown>,
    commercialFieldBases: Record<string, string | undefined> | undefined,
    sentValues: Record<string, unknown>,
    acknowledged: Record<string, unknown>
  ): Promise<boolean> {
    const result = await this.deps.patch(
      patch,
      fieldBases,
      commercialFieldBases
    );

    if (result.ok) {
      const serverSaved =
        result.saved && typeof result.saved === "object" ? result.saved : undefined;
      this.deps.onPatchAcknowledged?.({
        sent: sentValues,
        serverSaved,
        commercialFieldBases,
        acknowledged,
      });
      const current = this.deps.buildPayload();
      const nextAck = mergeQuotePatchAcknowledgement(
        acknowledged,
        sentValues,
        current,
        serverSaved
      );
      this.deps.setAcknowledgedBaseline(nextAck);
      this.clearPendingIfAcked(nextAck);
      return true;
    }

    if (result.status === 409) {
      this.deps.onExternalConflict?.(
        result.error ??
          "This quote was saved in another tab. Reload before saving."
      );
      return false;
    }

    this.deps.onPatchError?.(result.error);
    return false;
  }
}
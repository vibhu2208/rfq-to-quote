import {
  diffQuoteSavePayload,
  mergeQuotePatchBaseline,
} from "@/lib/quote-save-patch";

export type QuotePatchSaveResult =
  | { ok: true; updatedAt?: string; saved: Record<string, unknown> }
  | { ok: false; status: number; error?: string; serverUpdatedAt?: string };

export type QuotePatchSaveQueueDeps = {
  quoteId: () => string | undefined;
  buildPayload: () => Record<string, unknown>;
  getAcknowledgedBaseline: () => Record<string, unknown> | null;
  setAcknowledgedBaseline: (value: Record<string, unknown>) => void;
  getSentBaseline: () => Record<string, unknown> | null;
  setSentBaseline: (value: Record<string, unknown> | null) => void;
  getUpdatedAt: () => string | undefined;
  setUpdatedAt: (value: string) => void;
  getLastReceivedUpdatedAt: () => string | undefined;
  setLastReceivedUpdatedAt: (value: string) => void;
  patch: (body: Record<string, unknown>) => Promise<QuotePatchSaveResult>;
  refetchUpdatedAt: () => Promise<string | undefined>;
  onExternalConflict?: (message: string) => void;
  onPatchError?: (message?: string) => void;
};

export function isOwnTabQuoteConflict(
  expectedSent: string | undefined,
  serverUpdatedAt: string | undefined,
  lastReceivedInTab: string | undefined
): boolean {
  if (!serverUpdatedAt) return false;
  if (lastReceivedInTab && serverUpdatedAt === lastReceivedInTab) return true;
  if (expectedSent && serverUpdatedAt !== expectedSent && lastReceivedInTab) {
    const sentMs = Date.parse(expectedSent);
    const serverMs = Date.parse(serverUpdatedAt);
    const tabMs = Date.parse(lastReceivedInTab);
    if (
      Number.isFinite(sentMs) &&
      Number.isFinite(serverMs) &&
      Number.isFinite(tabMs) &&
      serverMs > sentMs &&
      serverMs === tabMs
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Serializes partial quote PATCH autosaves: at most one in flight, merges dirty
 * fields into the next request, and advances expectedUpdatedAt from responses.
 */
export class QuotePatchSaveQueue {
  private tail: Promise<boolean> = Promise.resolve(true);

  constructor(private readonly deps: QuotePatchSaveQueueDeps) {}

  enqueue(): Promise<boolean> {
    const run = this.tail.then(() => this.drain());
    this.tail = run.then(
      () => true,
      () => true
    );
    return run;
  }

  private async drain(): Promise<boolean> {
    for (;;) {
      const quoteId = this.deps.quoteId();
      const acknowledged = this.deps.getAcknowledgedBaseline();
      if (!quoteId || !acknowledged) return true;

      const flushPayload = this.deps.buildPayload();
      const diffBase = this.deps.getSentBaseline() ?? acknowledged;
      const patch = diffQuoteSavePayload(diffBase, flushPayload);
      if (!patch || Object.keys(patch).length === 0) return true;

      const optimisticSent = mergeQuotePatchBaseline(diffBase, patch);
      this.deps.setSentBaseline(optimisticSent);

      const sent = await this.sendOnce(patch);
      if (!sent.ok) {
        this.deps.setSentBaseline(this.deps.getAcknowledgedBaseline());
        return false;
      }

      if (typeof sent.updatedAt === "string") {
        this.deps.setUpdatedAt(sent.updatedAt);
        this.deps.setLastReceivedUpdatedAt(sent.updatedAt);
      }

      const ackAfterPatch = mergeQuotePatchBaseline(
        this.deps.getAcknowledgedBaseline() ?? diffBase,
        patch
      );
      this.deps.setAcknowledgedBaseline(ackAfterPatch);
      this.deps.setSentBaseline(ackAfterPatch);

      const remaining = diffQuoteSavePayload(ackAfterPatch, this.deps.buildPayload());
      if (!remaining) return true;
    }
  }

  private async sendOnce(
    patch: Record<string, unknown>,
    allowRetry = true
  ): Promise<{ ok: true; updatedAt?: string } | { ok: false }> {
    const expectedUpdatedAt = this.deps.getUpdatedAt();
    const body: Record<string, unknown> = { ...patch };
    if (expectedUpdatedAt) body.expectedUpdatedAt = expectedUpdatedAt;

    const result = await this.deps.patch(body);

    if (result.ok) {
      return { ok: true, updatedAt: result.updatedAt };
    }

    if (result.status !== 409) {
      this.deps.onPatchError?.(result.error);
      return { ok: false };
    }

    if (!allowRetry) {
      if (result.status === 409) {
        this.deps.onExternalConflict?.(
          result.error ??
            "This quote was saved in another tab. Reload before saving."
        );
      }
      return { ok: false };
    }

    const lastReceived = this.deps.getLastReceivedUpdatedAt();
    let serverUpdatedAt = result.serverUpdatedAt;
    if (
      isOwnTabQuoteConflict(expectedUpdatedAt, serverUpdatedAt, lastReceived)
    ) {
      if (!serverUpdatedAt) {
        serverUpdatedAt = await this.deps.refetchUpdatedAt();
      }
      if (serverUpdatedAt) {
        this.deps.setUpdatedAt(serverUpdatedAt);
      }
      const retry = await this.sendOnce(patch, false);
      return retry.ok ? retry : { ok: false };
    }

    this.deps.onExternalConflict?.(
      result.error ?? "This quote was saved in another tab. Reload before saving."
    );
    return { ok: false };
  }
}
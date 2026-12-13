import { useEffect } from "react";

/** Whether Escape should close a lightweight overlay (not Radix nested layers). */
export function escapeKeyShouldDismissDialog(event: KeyboardEvent): boolean {
  return event.key === "Escape" && !event.defaultPrevented;
}

/** Document-level Escape listener; capture phase so it works while inputs are focused. */
export function useDismissOnEscape(active: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (!escapeKeyShouldDismissDialog(event)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [active, onClose]);
}

type MouseLike = { target: EventTarget | null; currentTarget: EventTarget | null };

/** Dismiss when the overlay backdrop itself was clicked (not bubbled dialog content). */
export function dialogBackdropMouseEventShouldDismiss(event: MouseLike): boolean {
  return event.target === event.currentTarget;
}

export function dialogBackdropDismissProps(onClose: () => void) {
  const dismiss = (event: MouseLike) => {
    if (!dialogBackdropMouseEventShouldDismiss(event)) return;
    onClose();
  };
  return {
    onClick: dismiss,
    onMouseDown: dismiss,
  };
}

/** Stable `id` for `ModalShell` headings (`aria-labelledby`). */
export function modalShellTitleId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `modal-shell-${slug}` : "modal-shell-title";
}
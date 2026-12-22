export const CALL_STATUS_MENU_WIDTH = 208;
export const CALL_STATUS_MENU_HEIGHT = 228;

export function callStatusMenuCoords(
  rect: Pick<DOMRect, "top" | "bottom" | "left" | "right">,
  viewport: { width: number; height: number },
  menuWidth = CALL_STATUS_MENU_WIDTH,
  menuHeight = CALL_STATUS_MENU_HEIGHT
) {
  const spaceBelow = viewport.height - rect.bottom;
  const openUp = spaceBelow < menuHeight && rect.top > menuHeight;
  const top = openUp
    ? Math.max(8, rect.top - menuHeight - 4)
    : Math.min(rect.bottom + 4, viewport.height - menuHeight - 8);
  const alignedLeft = rect.right - menuWidth;
  const left = Math.min(
    Math.max(8, alignedLeft > 8 ? alignedLeft : rect.left),
    Math.max(8, viewport.width - menuWidth - 8)
  );
  return { top, left, openUp };
}

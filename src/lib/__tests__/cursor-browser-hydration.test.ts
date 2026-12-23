/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import {
  CURSOR_BROWSER_REF_ATTR,
  cursorBrowserHydrationScript,
  stripCursorBrowserRefs,
} from "@/lib/cursor-browser-hydration";

describe("stripCursorBrowserRefs", () => {
  it("removes Cursor inspector refs from the tree", () => {
    document.body.innerHTML = `<button ${CURSOR_BROWSER_REF_ATTR}="e1">Preview</button><p ${CURSOR_BROWSER_REF_ATTR}="e2">1 – 9 of 9</p>`;

    stripCursorBrowserRefs(document);

    expect(document.querySelector("button")?.hasAttribute(CURSOR_BROWSER_REF_ATTR)).toBe(
      false
    );
    expect(document.querySelector("p")?.hasAttribute(CURSOR_BROWSER_REF_ATTR)).toBe(false);
    expect(document.querySelector("button")?.textContent).toBe("Preview");
  });
});

describe("cursorBrowserHydrationScript", () => {
  it("strips refs while the document is hydrating, then leaves later refs alone", async () => {
    document.body.innerHTML = `<button id="preview">Preview</button>`;
    Object.defineProperty(document, "readyState", {
      configurable: true,
      get: () => "interactive",
    });
    const script = cursorBrowserHydrationScript();
    window.eval(script);
    await Promise.resolve();

    const button = document.getElementById("preview");
    button?.setAttribute(CURSOR_BROWSER_REF_ATTR, "e96");
    expect(button?.hasAttribute(CURSOR_BROWSER_REF_ATTR)).toBe(false);

    window.dispatchEvent(new Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 3100));

    button?.setAttribute(CURSOR_BROWSER_REF_ATTR, "e96");
    expect(button?.getAttribute(CURSOR_BROWSER_REF_ATTR)).toBe("e96");
  });
});

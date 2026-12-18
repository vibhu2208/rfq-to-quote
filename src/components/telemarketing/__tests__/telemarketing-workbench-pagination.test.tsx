/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  act,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  patchTelemarketingListUrlPage,
  telemarketingAddressBarSearch,
  telemarketingListUrlPath,
  telemarketingPageFromSearchParams,
} from "@/lib/telemarketing/list-url";
import { useSyncOneBasedListPageUrl } from "@/lib/use-sync-list-page-url";

const push = vi.fn();
const replace = vi.fn();

let searchParamsString = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(searchParamsString),
}));

const TOTAL = 334;
const PAGE_SIZE = 50;

function PaginationUrlProbe() {
  const searchParams = new URLSearchParams(searchParamsString);
  const [addressBarSearch, setAddressBarSearch] = useState<string | null>(null);
  const addressBarSearchRef = useRef<string | null>(null);
  addressBarSearchRef.current = addressBarSearch;

  const pageFromUrl = useMemo(
    () =>
      telemarketingPageFromSearchParams(
        new URLSearchParams(addressBarSearch ?? searchParams.toString())
      ),
    [addressBarSearch, searchParams]
  );

  const pageParamRaw = useMemo(() => {
    const params = new URLSearchParams(
      addressBarSearch ?? searchParams.toString()
    );
    return params.get("page");
  }, [addressBarSearch, searchParams]);

  const writePageOneBasedToUrl = useCallback(
    (oneBased: number, navigation: "push" | "replace") => {
      const params = new URLSearchParams(
        addressBarSearchRef.current ?? searchParamsString
      );
      patchTelemarketingListUrlPage(params, oneBased);
      setAddressBarSearch(params.toString());
      const path = telemarketingListUrlPath(params);
      if (navigation === "push") push(path);
      else replace(path);
    },
    []
  );

  const replacePageOneBased = useCallback(
    (oneBased: number) => writePageOneBasedToUrl(oneBased, "replace"),
    [writePageOneBasedToUrl]
  );

  const pushPageOneBased = useCallback(
    (oneBased: number) => writePageOneBasedToUrl(oneBased, "push"),
    [writePageOneBasedToUrl]
  );

  useSyncOneBasedListPageUrl({
    pageParamRaw,
    pageFromUrl,
    total: TOTAL,
    pageSize: PAGE_SIZE,
    pending: false,
    listReady: true,
    replacePage: replacePageOneBased,
  });

  useEffect(() => {
    function onPop() {
      const bar = telemarketingAddressBarSearch();
      setAddressBarSearch(bar);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return (
    <div>
      <span data-testid="page-from-url">{pageFromUrl}</span>
      <span data-testid="page-param-raw">{pageParamRaw ?? ""}</span>
      <button type="button" onClick={() => pushPageOneBased(2)}>
        Next
      </button>
    </div>
  );
}

afterEach(() => {
  cleanup();
  push.mockClear();
  replace.mockClear();
  searchParamsString = "";
  window.history.replaceState(window.history.state, "", "/telemarketing");
});

describe("Telemarketing workbench pagination URL sync", () => {
  it("pushes page 2 without replace clobbering async router.push", async () => {
    const user = userEvent.setup();
    render(<PaginationUrlProbe />);

    expect(screen.getByTestId("page-from-url").textContent).toBe("1");

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(push).toHaveBeenCalledWith("/telemarketing?page=2");
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByTestId("page-from-url").textContent).toBe("2");
    expect(screen.getByTestId("page-param-raw").textContent).toBe("2");
    expect(window.location.search).toBe("");
  });

  it("returns to page 1 on browser Back via popstate without replace", async () => {
    const user = userEvent.setup();
    window.history.replaceState(window.history.state, "", "/telemarketing");
    window.history.pushState(window.history.state, "", "/telemarketing?page=2");

    render(<PaginationUrlProbe />);

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("page-from-url").textContent).toBe("2");

    await act(async () => {
      window.history.back();
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("page-from-url").textContent).toBe("1");
    });
    expect(screen.getByTestId("page-param-raw").textContent).toBe("");
    expect(replace).not.toHaveBeenCalled();
  });
});
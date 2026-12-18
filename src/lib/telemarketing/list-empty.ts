export type TelemarketingListFilterState = {
  q: string;
  status: string;
  source: string;
  view: "active" | "archived";
  assignee: string;
  districtTag: string;
  boardTag: string;
  otherTag: string;
};

export function telemarketingMoreFiltersActive(
  assignee: string,
  districtTag: string,
  boardTag: string,
  otherTag: string = "ALL"
): boolean {
  return (
    assignee !== "ALL" ||
    districtTag !== "ALL" ||
    boardTag !== "ALL" ||
    otherTag !== "ALL"
  );
}

/** True when search, status tab, source, view, or More Filters narrow the list. */
export function telemarketingListFiltersActive(
  state: TelemarketingListFilterState
): boolean {
  return (
    Boolean(state.q.trim()) ||
    state.status !== "ALL" ||
    state.source !== "ALL" ||
    state.view !== "active" ||
    telemarketingMoreFiltersActive(
      state.assignee,
      state.districtTag,
      state.boardTag,
      state.otherTag
    )
  );
}
/** Hover popover for the leads list “Recent activity” column. */
export type LeadsActivityPopoverState = {
  rowId: string;
  top: number;
  left: number;
  items: {
    id: string;
    type: string;
    title: string;
    body?: string;
    createdAt: string;
  }[];
};

/** Popover must close when a lead drawer is open so it does not sit above the backdrop. */
export function shouldShowLeadsActivityPopover(
  popover: LeadsActivityPopoverState | null,
  drawerLeadId: string | null
): popover is LeadsActivityPopoverState {
  return Boolean(popover) && !drawerLeadId;
}

/** Clear hover popover whenever the detail drawer opens (URL or row navigation). */
export function leadsActivityPopoverAfterDrawerOpen(): LeadsActivityPopoverState | null {
  return null;
}
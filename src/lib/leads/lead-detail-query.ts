export class LeadDetailFetchError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "LeadDetailFetchError";
    this.status = status;
  }
}

export function leadDetailFetchErrorStatus(error: unknown): number | undefined {
  if (error instanceof LeadDetailFetchError) return error.status;
  if (
    error &&
    typeof error === "object" &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
  ) {
    return (error as { status: number }).status;
  }
  return undefined;
}

export async function fetchLeadDetail(
  id: string,
  view: "drawer" | "full" = "drawer"
) {
  const res = await fetch(
    `/api/leads/${id}${view === "drawer" ? "?view=drawer" : ""}`
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new LeadDetailFetchError(
      typeof data.error === "string" ? data.error : "Failed to load lead",
      res.status
    );
  }
  return res.json();
}
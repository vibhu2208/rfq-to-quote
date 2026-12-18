export type AddCatalogProductDialogMode = "no_match" | "alternative";

export function addCatalogProductDialogCopy(mode: AddCatalogProductDialogMode = "no_match"): {
  title: string;
  subtitle: string;
} {
  if (mode === "alternative") {
    return {
      title: "Add alternative product",
      subtitle:
        "Create a new catalog product to use as an alternative for this requirement. To pick an existing catalog item instead, use Search catalog.",
    };
  }
  return {
    title: "Add to catalog",
    subtitle:
      "No catalog match for this requirement. Fill the product fields and save it to your catalog.",
  };
}
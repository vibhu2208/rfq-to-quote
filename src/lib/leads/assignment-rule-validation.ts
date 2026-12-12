export type AssignmentRuleDraft = {
  name: string;
  userIds: string[];
};

export type AssignmentRuleTouched = {
  name?: boolean;
  assignees?: boolean;
};

export type AssignmentRuleFieldErrors = {
  name?: string;
  assignees?: string;
};

export function assignmentRuleFieldErrors(
  draft: AssignmentRuleDraft,
  opts: { touched: AssignmentRuleTouched; submitAttempted: boolean }
): AssignmentRuleFieldErrors {
  const { touched, submitAttempted } = opts;
  const show = (field: keyof AssignmentRuleTouched) =>
    Boolean(submitAttempted || touched[field]);

  const errors: AssignmentRuleFieldErrors = {};

  if (show("name") && !draft.name.trim()) {
    errors.name = "Rule name is required";
  }

  if (show("assignees") && draft.userIds.length === 0) {
    errors.assignees = "Select at least one assignee";
  }

  return errors;
}

export function assignmentRuleCanSave(draft: AssignmentRuleDraft): boolean {
  return Boolean(draft.name.trim()) && draft.userIds.length > 0;
}
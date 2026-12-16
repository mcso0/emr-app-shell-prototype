/** One person who can take the work. Same shape as the fulfillment eligible-assignee API. */
export type EmrAssigneeOption = {
  userId: string;
  displayName: string;
  title?: string | null;
  department?: string | null;
};

/** Lists with this many people or more get a search field. */
export const EMR_ASSIGNEE_SEARCH_THRESHOLD = 8;
const NO_DEPARTMENT = "기타";
/** Departments that usually do the work come first; the rest follow in name order. */
const DEFAULT_DEPARTMENT_ORDER = ["진료지원", "진료"];

function departmentRank(department: string, order: readonly string[]) {
  const index = order.findIndex((name) => department.startsWith(name));
  return index === -1 ? order.length : index;
}

/** Orders a picker list: me first, then by department (work departments first), then by name. */
export function groupEmrAssigneeOptions(
  options: readonly EmrAssigneeOption[],
  actorUserId?: string | null,
  departmentOrder: readonly string[] = DEFAULT_DEPARTMENT_ORDER,
) {
  const me = actorUserId ? options.find((option) => option.userId === actorUserId) ?? null : null;
  const groups = new Map<string, EmrAssigneeOption[]>();
  for (const option of options) {
    if (option.userId === me?.userId) continue;
    const department = option.department?.trim() || NO_DEPARTMENT;
    groups.set(department, [...(groups.get(department) ?? []), option]);
  }
  const departments = [...groups.entries()]
    .map(([department, people]) => ({
      department,
      people: [...people].sort((a, b) => a.displayName.localeCompare(b.displayName, "ko")),
    }))
    .sort((a, b) => {
      if (a.department === NO_DEPARTMENT) return 1;
      if (b.department === NO_DEPARTMENT) return -1;
      return departmentRank(a.department, departmentOrder) - departmentRank(b.department, departmentOrder)
        || a.department.localeCompare(b.department, "ko");
    });
  return { me, departments };
}

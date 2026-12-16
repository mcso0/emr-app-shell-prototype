import { expect, test as it } from "@playwright/test";

import { groupEmrAssigneeOptions } from "@/components/emr/assignee-order";

const people = [
  { userId: "desk-1", displayName: "한데스크", title: "데스크", department: "데스크" },
  { userId: "vet-2", displayName: "나수의", title: "수의사", department: "진료" },
  { userId: "tech-1", displayName: "송민재", title: "테크니션", department: "진료지원" },
  { userId: "vet-1", displayName: "가수의", title: "수의사", department: "진료" },
  { userId: "dir-1", displayName: "원장", title: "병원장", department: "경영" },
  { userId: "none-1", displayName: "무소속" },
];

it("lists me first, then work departments, then the rest by name", () => {
  const { me, departments } = groupEmrAssigneeOptions(people, "tech-1");
  expect(me?.displayName).toBe("송민재");
  expect(departments.map((group) => group.department)).toEqual(["진료", "경영", "데스크", "기타"]);
  expect(departments[0].people.map((person) => person.displayName)).toEqual(["가수의", "나수의"]);
});

it("keeps everyone grouped when the signed-in user is not eligible", () => {
  const { me, departments } = groupEmrAssigneeOptions(people, "someone-else");
  expect(me).toBeNull();
  expect(departments[0].department).toBe("진료지원");
  expect(departments.flatMap((group) => group.people)).toHaveLength(people.length);
});

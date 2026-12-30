import { describe, it, expect } from "vitest";

const HR_ROLES = new Set(["hr_admin", "hr_director", "super_admin", "system_admin"]);

function canAddOrEditPersonalDetails(role: string): boolean {
  return HR_ROLES.has(role);
}

describe("Personal Details Authorization (RBAC)", () => {
  it("allows HR Admin, HR Director, Super Admin, and System Admin to edit personal details", () => {
    expect(canAddOrEditPersonalDetails("hr_admin")).toBe(true);
    expect(canAddOrEditPersonalDetails("hr_director")).toBe(true);
    expect(canAddOrEditPersonalDetails("super_admin")).toBe(true);
    expect(canAddOrEditPersonalDetails("system_admin")).toBe(true);
  });

  it("denies regular employees from editing personal details", () => {
    expect(canAddOrEditPersonalDetails("employee")).toBe(false);
  });

  it("denies other non-HR roles from editing personal details", () => {
    expect(canAddOrEditPersonalDetails("accountant")).toBe(false);
    expect(canAddOrEditPersonalDetails("head_of_sales")).toBe(false);
  });
});

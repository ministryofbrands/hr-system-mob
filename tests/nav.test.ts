import { describe, it, expect } from "vitest";
import { navForRole, PORTAL_LABEL, NAV_ITEMS } from "@/lib/nav";
import type { Role } from "@/lib/store";

describe("navForRole", () => {
  const allRoles: Role[] = ["super_admin", "hr_director", "hr_admin", "employee"];

  it("never includes developer-super-admin for any company role", () => {
    allRoles.forEach((role) => {
      const items = navForRole(role);
      const hrefs = items.map((n) => n.href);
      expect(hrefs).not.toContain("/developer-super-admin");
      expect(hrefs).not.toContain("/developer");
    });
  });

  it("employees see fewer nav items than hr_admin", () => {
    const emp = navForRole("employee");
    const admin = navForRole("hr_admin");
    expect(admin.length).toBeGreaterThan(emp.length);
  });

  it("employee cannot see Employees, Reports, Audit Log, Salary Deductions, Credentials, Onboarding, Offboarding", () => {
    const items = navForRole("employee");
    const hrefs = items.map((n) => n.href);
    expect(hrefs).not.toContain("/employees");
    expect(hrefs).not.toContain("/reports");
    expect(hrefs).not.toContain("/audit-log");
    expect(hrefs).not.toContain("/salary-deductions");
    expect(hrefs).not.toContain("/credentials");
    expect(hrefs).not.toContain("/onboarding");
    expect(hrefs).not.toContain("/offboarding");
  });

  it("hr_director and hr_admin can see Salary Deductions and Credentials", () => {
    const directorItems = navForRole("hr_director");
    const adminItems = navForRole("hr_admin");
    const directorHrefs = directorItems.flatMap((n) => [n.href, ...(n.children?.map((c) => c.href) || [])]);
    const adminHrefs = adminItems.flatMap((n) => [n.href, ...(n.children?.map((c) => c.href) || [])]);
    expect(directorHrefs).toContain("/salary-deductions");
    expect(adminHrefs).toContain("/salary-deductions");
    expect(directorHrefs).toContain("/credentials");
    expect(adminHrefs).toContain("/credentials");
  });

  it("hr_director can see Reports, Approvals, Live Map, and Company Settings", () => {
    const items = navForRole("hr_director");
    const hrefs = items.map((n) => n.href);
    expect(hrefs).toContain("/reports");
    expect(hrefs).toContain("/approvals");
    expect(hrefs).toContain("/attendance/map");
    expect(hrefs).toContain("/company-settings");
  });

  it("super_admin can see Audit Log and Company Settings", () => {
    const items = navForRole("super_admin");
    const hrefs = items.map((n) => n.href);
    expect(hrefs).toContain("/audit-log");
    expect(hrefs).toContain("/company-settings");
  });

  it("hr_admin can see Approvals and cannot see Audit Log", () => {
    const items = navForRole("hr_admin");
    const hrefs = items.map((n) => n.href);
    expect(hrefs).toContain("/approvals");
    expect(hrefs).not.toContain("/audit-log");
  });

  it("system_admin, hr_director, hr_admin, and super_admin can access Recruitment module", () => {
    const roles: Role[] = ["system_admin", "hr_director", "hr_admin", "super_admin"];
    roles.forEach((r) => {
      const items = navForRole(r);
      const hrefs = items.map((n) => n.href);
      expect(hrefs).toContain("/recruitment");
    });
  });

  it("respects activeModules — hides items when module is disabled", () => {
    const items = navForRole("employee", { leave: false, payroll: false, attendance: false });
    const hrefs = items.map((n) => n.href);
    expect(hrefs).not.toContain("/leave");
    expect(hrefs).not.toContain("/payroll");
  });

  it("shows module-gated items when module is enabled", () => {
    const items = navForRole("employee", { leave: true, payroll: true });
    const hrefs = items.map((n) => n.href);
    expect(hrefs).toContain("/leave");
    expect(hrefs).toContain("/payroll");
  });

  it("all returned nav items have label, href, and icon", () => {
    allRoles.forEach((role) => {
      navForRole(role).forEach((item) => {
        expect(item.label).toBeTruthy();
        expect(item.href).toBeTruthy();
        expect(item.icon).toBeTruthy();
      });
    });
  });
});

describe("PORTAL_LABEL", () => {
  it("has a label for every role", () => {
    const roles: Role[] = ["super_admin", "hr_director", "hr_admin", "employee"];
    roles.forEach((role) => {
      expect(PORTAL_LABEL[role]).toBeTruthy();
    });
  });

  it("HR Director portal label contains 'HR Director'", () => {
    expect(PORTAL_LABEL["hr_director"]).toContain("HR Director");
  });

  it("HR Admin portal label contains 'HR Admin'", () => {
    expect(PORTAL_LABEL["hr_admin"]).toContain("HR Admin");
  });
});

describe("NAV_ITEMS", () => {
  it("has no duplicate hrefs", () => {
    const hrefs = NAV_ITEMS.map((n) => n.href);
    const unique = new Set(hrefs);
    expect(unique.size).toBe(hrefs.length);
  });

  it("every item has a non-empty label and href starting with /", () => {
    NAV_ITEMS.forEach((item) => {
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.href).toMatch(/^\//);
    });
  });
});

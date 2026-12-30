import {
  LayoutGrid, User, CalendarOff, Clock, Wallet, TrendingUp, Settings,
  Users, BarChart3, ScrollText, LogOut, Contact, ShieldCheck, Landmark,
  UsersRound, ClipboardList, Building2, Terminal, Briefcase, UserPlus, Bell,
  Laptop, BadgePercent, Key, MapPin, CreditCard, FileText, Activity, MousePointer,
  Sparkles, GraduationCap, ArrowUpRight, Package, Fingerprint, Printer,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "./store";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  roles?: Role[]; // omit = visible to everyone
  moduleKey?: string; // matches active_modules key in company config
  children?: NavItem[];
};

const ACCOUNTING_ROLES: Role[] = ["accountant", "hr_admin", "hr_director", "super_admin", "system_admin"];

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutGrid, moduleKey: "dashboard" },
  {
    label: "Attendance",
    href: "/attendance",
    icon: Clock,
    moduleKey: "attendance",
    children: [
      { label: "Attendance Terminal", href: "/attendance", icon: Clock, moduleKey: "attendance" },
      { label: "Print & Export Register", href: "/attendance?action=print", icon: Printer, moduleKey: "attendance" },
      { label: "Live Employee Map", href: "/attendance/map", icon: MapPin, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "live_map" },
    ],
  },
  {
    label: "Employees",
    href: "/employees",
    icon: Users,
    roles: ["accountant", "hr_admin", "hr_director", "super_admin", "system_admin"],
    moduleKey: "employees",
    children: [
      { label: "Employee Directory", href: "/employees", icon: Users, roles: ["accountant", "hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "employees" },
      { label: "Onboarding", href: "/onboarding", icon: UserPlus, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "onboarding" },
      { label: "Offboarding", href: "/offboarding", icon: LogOut, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "offboarding" },
      { label: "Employee Credentials", href: "/credentials", icon: Key, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "credentials" },
    ],
  },
  {
    label: "Payroll",
    href: "/payroll",
    icon: Wallet,
    moduleKey: "payroll",
    children: [
      { label: "Payroll Overview", href: "/payroll", icon: Wallet, moduleKey: "payroll" },
      { label: "Salary Report", href: "/payroll?tab=salary-report", icon: ScrollText, roles: ACCOUNTING_ROLES, moduleKey: "payroll" },
      { label: "Salary Cut Rules", href: "/salary-deductions", icon: BadgePercent, roles: ACCOUNTING_ROLES, moduleKey: "epf_etf" },
    ],
  },
  { label: "Notifications", href: "/notifications", icon: Bell, moduleKey: "notifications" },
  { label: "My Profile", href: "/profile", icon: User, moduleKey: "profile" },
  { label: "Leave", href: "/leave", icon: CalendarOff, moduleKey: "leave" },
  { label: "Fingerprint Device", href: "/fingerprint", icon: Fingerprint, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "attendance" },
  { label: "WFH Requests", href: "/wfh", icon: Laptop, moduleKey: "wfh" },
  { label: "Live Map", href: "/attendance/map", icon: MapPin, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "live_map" },

  // ====================================================================
  // ACCOUNTS & ENTERPRISE FINANCE MODULE (Collapsible Sub-menu Group)
  // Accessible to Admin, HR Director, HR Admin, System Admin & Accountant.
  // Customizable by Developer Super Admin via active_modules toggles.
  // ====================================================================
  {
    label: "Accountant Portal",
    href: "/accountant",
    icon: Landmark,
    roles: ACCOUNTING_ROLES,
    moduleKey: "accountant",
    children: [
      { label: "Expenses Tracker", href: "/expenses", icon: CreditCard, roles: ACCOUNTING_ROLES },
      { label: "Income Tracker", href: "/expenses?tab=income", icon: ArrowUpRight, roles: ACCOUNTING_ROLES },
      { label: "Salary & Tax", href: "/salary-management", icon: Landmark, roles: ACCOUNTING_ROLES, moduleKey: "salary_tax" },
      { label: "Salary Deductions", href: "/salary-deductions", icon: BadgePercent, roles: ACCOUNTING_ROLES, moduleKey: "epf_etf" },
      { label: "Petty Cash Reconciliation", href: "/accountant/petty-cash", icon: Wallet, roles: ACCOUNTING_ROLES, moduleKey: "petty_cash" },
      { label: "Financial Reports", href: "/accountant/financial-reports", icon: ClipboardList, roles: ACCOUNTING_ROLES, moduleKey: "financial_reports" },
    ],
  },

  // ====================================================================
  // HR, SALES & OTHER MODULES
  // ====================================================================
  {
    label: "Operations & Insights",
    href: "/performance",
    icon: Activity,
    children: [
      { label: "Sales & Revenue", href: "/sales", icon: TrendingUp, roles: ["head_of_sales", "hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "sales" },
      { label: "Org Chart", href: "/org-chart", icon: Building2, moduleKey: "org_chart" },
      { label: "Performance", href: "/performance", icon: TrendingUp, moduleKey: "performance" },
      { label: "Activity & Live Tracking", href: "/employee-monitoring", icon: Activity, roles: ["employee", "accountant", "hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "monitoring" },
      { label: "WFH Mouse & Activity Monitoring", href: "/wfh-monitoring", icon: MousePointer, roles: ["hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "wfh" },
      { label: "Analytics", href: "/analytics", icon: BarChart3, roles: ["accountant", "hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "analytics" },
      { label: "Reports", href: "/reports", icon: ClipboardList, roles: ["accountant", "hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "reports" },
      { label: "Approvals", href: "/approvals", icon: ShieldCheck, roles: ["accountant", "hr_admin", "hr_director", "super_admin", "system_admin"], moduleKey: "approvals" },
    ],
  },
  { label: "Developer Super Admin", href: "/developer-super-admin", icon: Building2, roles: ["super_admin"] },
  { label: "Company Settings", href: "/company-settings", icon: Settings, roles: ["hr_director", "super_admin", "system_admin"], moduleKey: "company_settings" },
  { label: "Audit Log", href: "/audit-log", icon: ScrollText, roles: ["super_admin", "system_admin"], moduleKey: "audit_log" },
  { label: "Developer Console", href: "/developer", icon: Terminal, roles: ["super_admin"] },
  { label: "Settings", href: "/settings", icon: Settings, moduleKey: "settings" },
];

/** Portal label shown in the header/sidebar so each role feels like its
 *  own dedicated experience, per the spec's "four specialized portals". */
export const PORTAL_LABEL: Record<Role, string> = {
  super_admin: "Admin",
  system_admin: "System Admin Portal",
  hr_director: "HR Director Portal",
  hr_admin: "HR Admin Portal",
  employee: "Employee Portal",
  accountant: "Accountant Portal",
  head_of_sales: "Head of Sales Portal",
  stock_manager: "Stock Manager Portal",
};

export function navForRole(role: Role, activeModules?: Record<string, boolean>) {
  return NAV_ITEMS.filter((n) => {
    if (n.href === "/developer-super-admin" || n.href === "/developer") return false;
    if (n.roles && !n.roles.includes(role)) return false;
    if (n.moduleKey && activeModules && activeModules[n.moduleKey] === false) return false;
    return true;
  }).map((n) => {
    if (n.children) {
      const filteredChildren = n.children.filter((child) => {
        if (child.roles && !child.roles.includes(role)) return false;
        if (child.moduleKey && activeModules && activeModules[child.moduleKey] === false) return false;
        return true;
      });
      return { ...n, children: filteredChildren };
    }
    return n;
  }).filter((n) => {
    if (n.children && n.children.length === 0) return false;
    return true;
  });
}

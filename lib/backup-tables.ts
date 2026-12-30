// Tables covered by the Developer Console's backup/restore tool.
// Deliberately configuration/reference data only — never users, employees,
// payroll, attendance, or leave records. See the comment at the top of
// supabase/migrations/0025_developer_console.sql for why.
export const BACKUP_TABLES = [
  "company_profile",
  "departments",
  "branches",
  "designations",
  "employment_types",
  "work_shifts",
  "holidays",
  "leave_types",
  "feature_flags",
  "app_settings",
  "role_permissions",
] as const;

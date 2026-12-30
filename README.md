# MOB HR System — Ministry of Brands Workforce & Finance Platform

**MOB HR System** is a full-stack enterprise Human Resources, Attendance, Payroll, and Financial Accounting platform built with **Next.js 14 (App Router)**, **TypeScript**, **React 18**, **Tailwind CSS**, and **Supabase PostgreSQL**.

---

## Meta Craze Workspace Access

Use the **Meta Craze** tenant credentials configured in your environment/database to sign in:

| Role | Email | Password | Portal Access |
| :--- | :--- | :--- | :--- |
| **HR Director** | `<meta-craze-director-email>` | `<set-in-auth-provider>` | Executive dashboard, payroll finalization, approvals & employee files |
| **HR Admin** | `<meta-craze-hr-email>` | `<set-in-auth-provider>` | Employee directory, onboarding, offboarding & attendance management |
| **Accountant** | `<meta-craze-accountant-email>` | `<set-in-auth-provider>` | Petty cash reconciliation, expenses, income & financial reports |
| **Employee** | `<meta-craze-employee-email>` | `<set-in-auth-provider>` | Self-service profile, attendance log, leave, WFH & payslips |

> **Security Note:** Live passwords and `.env.local` secrets are intentionally excluded from version control. Replace the placeholders above only in private internal documentation.

---

## Core Modules

- **Attendance & Biometrics**: Daily attendance terminal, shift management, manual attendance entry, biometric device integration, live employee map, and printable/PDF attendance registers.
- **Employee Lifecycle**: Employee directory, onboarding checklists with offer letters, offboarding clearance with 24-hour access revocation, and employee credentials management.
- **Payroll & Statutory Compliance**: Monthly and daily payroll runs, EPF (12% employer / 8% employee) & ETF (3%) calculations, salary cut rules, and official government-style PDF payslips.
- **Accountant Portal**: Expense and income tracking, petty cash reconciliation, salary & tax management, and financial reporting.
- **Operations & Insights**: Sales & revenue tracking, org chart, performance reviews, WFH monitoring, analytics, reports, and executive approvals.
- **Security & Access Control**: Custom JWT sessions, CSRF protection (`csrfHeaders()`), rate limiting, account locking, 2FA/MFA with recovery codes, and 6-role RBAC.

---

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons, Recharts
- **Backend & Database**: Next.js Route Handlers, Supabase PostgreSQL
- **Security**: JWT authentication, CSRF headers, TOTP 2FA/MFA, role-based access control

---

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy [`.env.example`](.env.example) to `.env.local` and fill in your Supabase, JWT, and biometric device credentials:

   ```bash
   cp .env.example .env.local
   ```

3. **Run the development server**

   ```bash
   npm run dev
   ```

4. **Type-check**

   ```bash
   node --max-old-space-size=4096 ./node_modules/typescript/bin/tsc --noEmit
   ```

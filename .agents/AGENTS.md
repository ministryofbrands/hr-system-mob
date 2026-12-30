# MOB HR System — Project Guidelines & Accounting AI Rules

## Core System Architecture & Technologies
- **Framework**: Next.js 14 (App Router) with TypeScript & React 18
- **Styling**: Vanilla Tailwind CSS + Glassmorphism design system + Lucide Icons
- **Database & Auth**: Supabase PostgreSQL with custom JWT session handling & NextAuth
- **Security Protocols**: CSRF headers (`csrfHeaders()`), Rate-limiting (HTTP 429), Account locking (HTTP 423), MFA/2FA backup code recovery, strict RBAC across 6 roles (`super_admin`, `system_admin`, `hr_director`, `hr_admin`, `accountant`, `employee`).

## Accounting & Finance Rules
- **Accounts Payable (AP)**:
  - Enforce 3-Way Matching (Purchase Order + Goods Received Note + Vendor Invoice).
  - Purchase Requests require budget approval before generating Purchase Orders.
  - Payment Proposals must verify bank account details against Vendor Master.
- **Bank Reconciliation**:
  - Compare uploaded bank statements against general ledger entries.
  - Report unrecorded deposits, uncleared checks, and variances.
- **Payroll & Tax Calculations**:
  - Enforce EPF Employer (12%) + Employee (8%) contributions.
  - Enforce ETF (3%) contributions.
  - Deduct salary advances and loan installments from gross salary automatically.

## Employee Privacy & Activity Monitoring
- **WFH Activity Monitoring**:
  - Scoped STRICTLY to approved Work-From-Home (`wfh_mode = true`) employees during shift hours.
  - Auto-shuts down tracking at 17:15.
  - Aggregate activity into periodic timeline events; NEVER log raw mouse coordinates, screenshots, or private messages.
- **Location Tracking**:
  - Live Leaflet map geofencing showing Office / WFH / On-Site status.

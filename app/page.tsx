"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import { useStore } from "@/lib/store";
import EmployeeDashboard from "@/components/dashboards/EmployeeDashboard";
import HRAdminDashboard from "@/components/dashboards/HRAdminDashboard";
import HRDirectorDashboard from "@/components/dashboards/HRDirectorDashboard";
import SuperAdminDashboard from "@/components/dashboards/SuperAdminDashboard";
import AccountantDashboard from "@/components/dashboards/AccountantDashboard";
import StockManagerDashboard from "@/components/dashboards/StockManagerDashboard";

export default function DashboardPage() {
  const { profile, authLoading } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && profile?.role === "head_of_sales") {
      router.replace("/sales");
    }
  }, [profile?.role, authLoading, router]);

  return (
    <AppShell>
      {(profile.role === "super_admin" || profile.role === "system_admin") && <SuperAdminDashboard />}
      {profile.role === "hr_director" && <HRDirectorDashboard />}
      {profile.role === "hr_admin" && <HRAdminDashboard />}
      {profile.role === "employee" && <EmployeeDashboard />}
      {profile.role === "accountant" && <AccountantDashboard />}
      {profile.role === "stock_manager" && <StockManagerDashboard />}
    </AppShell>
  );
}

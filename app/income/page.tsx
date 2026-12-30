import { redirect } from "next/navigation";

export default function IncomeTrackerRedirectPage() {
  redirect("/expenses?tab=income");
}

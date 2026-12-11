import type { Metadata } from "next";
import { DashboardView } from "@/components/views/DashboardView";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Overview of open risk alerts, exposure and alert volume in the FinTrac console.",
};

export default function Page() {
  return <DashboardView />;
}

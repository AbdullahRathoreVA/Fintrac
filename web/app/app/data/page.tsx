import type { Metadata } from "next";
import { DataCardView } from "@/components/views/DataCardView";

export const metadata: Metadata = {
  title: "Data card",
  description: "Provenance, composition and limitations of the synthetic dataset behind FinTrac.",
};

export default function Page() {
  return <DataCardView />;
}

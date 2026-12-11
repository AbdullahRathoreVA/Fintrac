import type { Metadata } from "next";
import { ModelLabView } from "@/components/views/ModelLabView";

export const metadata: Metadata = {
  title: "Model lab",
  description: "Model comparison, precision-recall, calibration, workload trade-offs and leakage study.",
};

export default function Page() {
  return <ModelLabView />;
}

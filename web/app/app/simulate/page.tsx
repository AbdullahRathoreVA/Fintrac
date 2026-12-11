import type { Metadata } from "next";
import { ScenarioLabView } from "@/components/views/ScenarioLabView";

export const metadata: Metadata = {
  title: "Scenario lab",
  description: "Run controlled test scenarios through the live risk model and watch each score and explanation.",
};

export default function Page() {
  return <ScenarioLabView />;
}

import type { Metadata } from "next";
import { AlertQueueView } from "@/components/views/AlertQueueView";

export const metadata: Metadata = {
  title: "Alert queue",
  description: "Review, filter and prioritise risk alerts awaiting investigation.",
};

export default function Page() {
  return <AlertQueueView />;
}

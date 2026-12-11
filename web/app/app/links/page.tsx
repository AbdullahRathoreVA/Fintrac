import type { Metadata } from "next";
import { LinksView } from "@/components/views/LinksView";

export const metadata: Metadata = {
  title: "Link checker",
  description: "Check suspicious links and SMS messages for scam signals.",
};

export default function Page() {
  return <LinksView />;
}

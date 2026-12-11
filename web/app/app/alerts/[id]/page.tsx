import type { Metadata } from "next";
import { AlertDetailView } from "@/components/views/AlertDetailView";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Alert #${id}`,
    description: "Risk alert detail with explanation, customer context, related activity and investigation history.",
  };
}

export default async function Page({ params }: { params: Params }) {
  const { id } = await params;
  return <AlertDetailView id={id} />;
}

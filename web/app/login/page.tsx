import type { Metadata } from "next";
import { LoginView } from "@/components/views/LoginView";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to the FinTrac analyst console to review and investigate risk alerts.",
  alternates: { canonical: "/login" },
};

export default function LoginPage() {
  return <LoginView />;
}

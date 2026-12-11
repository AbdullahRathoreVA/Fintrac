import Link from "next/link";
import { Compass } from "lucide-react";
import { Logo } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <Compass className="mt-10 h-10 w-10 text-cyan-300" aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold text-white">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-400">The page you were looking for doesn&apos;t exist or has moved.</p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-100 hover:bg-white/[0.08]">
          Home
        </Link>
        <Link href="/app" className="rounded-xl bg-cyan-300 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-cyan-200">
          Analyst console
        </Link>
      </div>
    </main>
  );
}

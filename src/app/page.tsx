"use client";

import { useSession } from "next-auth/react";
import { Spinner, useIsHydrated } from "@heroui/react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { AppShell } from "@/components/shell/app-shell";
import { SectionView } from "@/components/shell/section-view";
import { useAppStore } from "@/stores/app-store";

export default function Home() {
  const { data: session, status } = useSession();
  const section = useAppStore((s) => s.section);
  const isHydrated = useIsHydrated();

  // Avoid hydration mismatch: render a neutral shell until hydrated
  if (!isHydrated || status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Spinner size="lg" color="primary" />
      </div>
    );
  }

  if (status === "unauthenticated" || !session) {
    return <SignInForm />;
  }

  return (
    <AppShell>
      <SectionView section={section} />
    </AppShell>
  );
}

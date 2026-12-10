"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { restoreSession, type Session } from "@/lib/api";
import { Navigation } from "./nav";
import { RoleGuard } from "./guard";

export function AppShell({ role, children }: { role: "admin" | "owner" | "manager" | "member"; children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect(() => {
    let active = true;
    restoreSession()
      .then((restoredSession) => {
        if (!active) return;
        if (restoredSession) setSession(restoredSession);
        else router.replace("/login");
      })
      .catch(() => {
        if (active) router.replace("/login");
      })
      .finally(() => {
        if (active) setIsRestoring(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <>
      <Navigation role={role} />
      <main className="mx-auto w-full max-w-6xl p-6">
        {session ? (
          <RoleGuard role={role} session={session}>{children}</RoleGuard>
        ) : isRestoring ? (
          <p role="status">Loading session…</p>
        ) : null}
      </main>
    </>
  );
}

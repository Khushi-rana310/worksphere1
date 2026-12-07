"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@/lib/api";

export function RoleGuard({ session, role, children }: { session: Session | null; role: "admin" | "owner" | "manager" | "member"; children: React.ReactNode }) {
  const router = useRouter(); const pathname = usePathname();
  useEffect(() => {
    const allowed = role === "admin" ? session?.user.isPlatformAdmin : role === "owner" ? session?.role === "OWNER" : role === "manager" ? session?.role === "PROJECT_MANAGER" : ["MEMBER", "AUDITOR"].includes(session?.role ?? "");
    // This guard is UX only; the API enforces real authorization.
    if (!session || !allowed) router.replace("/login");
  }, [pathname, role, router, session]);
  return <>{children}</>;
}

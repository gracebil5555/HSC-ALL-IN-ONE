"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTenant } from "@/context/TenantContext";
import { getDefaultAppRoute } from "@/types/auth.types";

export default function Home() {
  const router = useRouter();
  const { currentUser, isAuthLoading } = useTenant();

  useEffect(() => {
    if (isAuthLoading) return;
    router.replace(getDefaultAppRoute(currentUser));
  }, [currentUser, isAuthLoading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 text-xs text-gray-500">
      Chargement de votre espace HSC…
    </div>
  );
}

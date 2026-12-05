"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { Backdrop } from "@/components/layout/Backdrop";
import { RoleScopeBanner } from "@/components/layout/RoleScopeBanner";
import { BottomActionBar } from "@/components/layout/BottomActionBar";
import { useSidebar, SidebarProvider } from "@/context/SidebarContext";
import { useTenant } from "@/context/TenantContext";
import { getDefaultAppRoute } from "@/types/auth.types";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </SidebarProvider>
  );
}

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isExpanded, isHovered } = useSidebar();
  const { currentUser, isAuthLoading } = useTenant();

  const canAccessWebConsole = Boolean(
    currentUser &&
      (currentUser.allowed_apps?.includes("web") ||
        ["SUPER_SUPER_ADMIN", "SUPER_ADMIN", "ADMIN_DEPT"].includes(
          currentUser.effective_role || currentUser.role
        ))
  );

  useEffect(() => {
    if (isAuthLoading) return;
    if (!currentUser) {
      router.replace("/login");
      return;
    }
    if (!canAccessWebConsole) {
      router.replace(getDefaultAppRoute(currentUser));
    }
  }, [isAuthLoading, currentUser, canAccessWebConsole, router]);

  if (isAuthLoading || !currentUser || !canAccessWebConsole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 text-xs text-gray-500">
        Vérification de la session…
      </div>
    );
  }

  const isWide = isExpanded || isHovered;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors overflow-x-hidden">
      <Backdrop />
      <Sidebar />

      <div
        className={`flex flex-col min-h-screen min-w-0 transition-all duration-300 ease-in-out ${
          isWide ? "xl:ml-[290px]" : "xl:ml-[90px]"
        } ml-0`}
      >
        <Header />
        <main className="flex-1 min-w-0 p-3.5 pb-24 mx-auto w-full max-w-[1536px] sm:p-5 md:p-6 lg:p-8 xl:pb-8">
          <RoleScopeBanner />
          {children}
        </main>
        <BottomActionBar />
      </div>
    </div>
  );
}

"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTenant } from "@/context/TenantContext";
import { InstallPwaButton } from "@/components/pwa/InstallPwaButton";
import { LogOut, LayoutDashboard, User } from "lucide-react";

export default function CellcoAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { currentUser, isAuthLoading, clearSession } = useTenant();

  useEffect(() => {
    if (!isAuthLoading && !currentUser) {
      router.replace("/login");
    }
  }, [isAuthLoading, currentUser, router]);

  if (isAuthLoading || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 text-xs">
        Chargement de l&apos;application Cellco HSC…
      </div>
    );
  }

  const canUseWeb =
    currentUser.allowed_apps?.includes("web") ||
    ["SUPER_SUPER_ADMIN", "SUPER_ADMIN", "ADMIN_DEPT"].includes(
      currentUser.effective_role || currentUser.role
    );

  const handleLogout = () => {
    clearSession();
    router.replace("/login");
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white p-1 shrink-0 overflow-hidden">
              <img
                src="/logo-hsc.jpg"
                alt="HSC"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wide uppercase text-amber-400">
                HSC · App Cellco (Cellule Connectée)
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                {currentUser.first_name} {currentUser.last_name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <InstallPwaButton
              manifestPath="/manifest-cellco.webmanifest"
              appName="HSC Cellco · GDC"
            />
            {canUseWeb && (
              <Link
                href="/dashboard"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Ouvrir la Console Web"
              >
                <LayoutDashboard className="w-4 h-4" />
              </Link>
            )}
            <Link
              href="/member-app"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Basculer vers App Membre"
            >
              <User className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 transition-colors"
              title="Se déconnecter"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-4 pb-24">
        {children}
      </main>
    </div>
  );
}

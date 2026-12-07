"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTenant } from "@/context/TenantContext";
import { authService } from "@/services/auth.service";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  AlertCircle,
  ShieldCheck,
  UserCheck,
  ChevronDown,
  Wallet,
  Boxes,
  Music,
  HeartHandshake,
  FileText,
  Heart,
  Radio,
  Compass,
  Sparkles,
  Users,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";

import { getDefaultAppRoute } from "@/types/auth.types";

const OTHER_DEMO_ACCOUNTS = [
  {
    group: "Départements · Mpita (Église Mère)",
    items: [
      {
        label: "Finances & Trésorerie",
        subtitle: "Diaconesse Grace MAVOUNGOU · Caisse & Journal",
        username: "grace.mavoungou",
        icon: Wallet,
        color: "text-amber-600 dark:text-amber-400",
      },
      {
        label: "Patrimoine & Logistique",
        subtitle: "Responsable Mireille OKA · Actifs, Stocks & Inventaires",
        username: "mireille.oka",
        icon: Boxes,
        color: "text-sky-600 dark:text-sky-400",
      },
      {
        label: "Chorale & Chantres",
        subtitle: "Bergère Géraldine MOUKALA · Chantres & Répétitions",
        username: "geraldine.louange",
        icon: Music,
        color: "text-purple-600 dark:text-purple-400",
      },
      {
        label: "Accueil & Protocole",
        subtitle: "Frère David MABIALA · Nouveaux venus & Assimilation",
        username: "david.accueil",
        icon: HeartHandshake,
        color: "text-teal-600 dark:text-teal-400",
      },
      {
        label: "Secrétariat & Administration",
        subtitle: "Responsable Secrétariat · Registres & Suivi",
        username: "secretariat.mpita",
        icon: FileText,
        color: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "Social & Entraide",
        subtitle: "Responsable Social · Alertes & Assistance",
        username: "social.mpita",
        icon: Heart,
        color: "text-rose-600 dark:text-rose-400",
      },
      {
        label: "Communication & Médias",
        subtitle: "Responsable Communication · SMS, WhatsApp & Mailing",
        username: "communication.mpita",
        icon: Radio,
        color: "text-indigo-600 dark:text-indigo-400",
      },
      {
        label: "Évangélisation & Missions",
        subtitle: "Responsable Évangélisation · Suivi âmes & Missions",
        username: "evangelisation.mpita",
        icon: Compass,
        color: "text-orange-600 dark:text-orange-400",
      },
      {
        label: "Ministère de la Jeunesse",
        subtitle: "Responsable Jeunesse · Activités & Membres",
        username: "jeunesse.mpita",
        icon: Sparkles,
        color: "text-pink-600 dark:text-pink-400",
      },
      {
        label: "Délégué Direction d'Église",
        subtitle: "Ancien Jean BOUESSO · Adjoint Pasteur Chancel",
        username: "jean.bouesso",
        icon: Users,
        color: "text-emerald-600 dark:text-emerald-400",
      },
    ],
  },
  {
    group: "Applications Mobiles (PWA)",
    items: [
      {
        label: "Cellco · GDC (App Mobile)",
        subtitle: "Responsable Cellco Mpita Centre · Pointage & Urgences",
        username: "cellco.mpita",
        icon: Smartphone,
        color: "text-indigo-600 dark:text-indigo-400",
      },
      {
        label: "Membre Fidèle (App Mobile)",
        subtitle: "Membre HSC Mpita · Carte QR, Annuaire CV & Actus",
        username: "membre.mpita",
        icon: Smartphone,
        color: "text-emerald-600 dark:text-emerald-400",
      },
    ],
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { currentUser, isAuthLoading, initializeSession } = useTenant();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showOtherAccounts, setShowOtherAccounts] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  React.useEffect(() => {
    if (!isAuthLoading && currentUser) {
      router.replace(getDefaultAppRoute(currentUser));
    }
  }, [isAuthLoading, currentUser, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");
    try {
      await authService.login(email.trim(), password);
      const user = await initializeSession();
      if (!user) {
        throw new Error("Impossible de charger le profil utilisateur.");
      }
      router.replace(getDefaultAppRoute(user));
    } catch (err: any) {
      console.error("Login failed:", err);
      const serverMsg =
        err?.response?.data?.detail ||
        "Identifiants incorrects ou serveur indisponible. Veuillez vérifier vos accès.";
      setErrorMsg(serverMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const selectAccount = (identifiant: string, mdp: string) => {
    setEmail(identifiant);
    setPassword(mdp);
    setErrorMsg("");
    setShowOtherAccounts(false);
  };

  return (
    <div className="mx-auto w-full max-w-md">
      {/* Mobile Brand Header */}
      <div className="mb-6 flex items-center gap-3 lg:hidden">
        <div className="flex items-center justify-center w-12 h-12 rounded-2xl overflow-hidden bg-white p-1 border border-gray-200 dark:border-gray-700 shadow-theme-xs">
          <img
            src="/logo-hsc.jpg"
            alt="Logo HSC"
            className="w-full h-full object-contain"
          />
        </div>
        <div>
          <span className="font-bold text-gray-900 dark:text-white block">
            HSC Platform
          </span>
          <span className="text-[11px] text-gray-500">Église Hauts Standards</span>
        </div>
      </div>

      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-white/90 mb-2">
          Connexion
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Accédez à la console de gestion ecclésiale multi-sites HSC.
        </p>
      </div>

      {/* Message d'erreur visible */}
      {errorMsg && (
        <div className="mb-5 p-3.5 rounded-xl bg-error-50 dark:bg-error-500/10 border border-error-200 dark:border-error-500/20 text-error-700 dark:text-error-400 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-error-500" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4 sm:space-y-5">
        <div>
          <Label htmlFor="email" required>
            Identifiant / Email
          </Label>
          <Input
            id="email"
            type="text"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            startIcon={<Mail className="w-4 h-4" />}
            placeholder="roland.elenga@hsc-eglise.org ou roland.elenga"
            required
          />
        </div>

        <div>
          <Label htmlFor="password" required>
            Mot de passe
          </Label>
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            startIcon={<Lock className="w-4 h-4" />}
            placeholder="Entrez votre mot de passe"
            endIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="cursor-pointer hover:text-gray-600 dark:hover:text-gray-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
            required
          />
        </div>

        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 cursor-pointer text-gray-600 dark:text-gray-400 select-none">
            <input
              type="checkbox"
              defaultChecked
              className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500/20"
            />
            <span>Se souvenir de moi</span>
          </label>

          <Link
            href="/forgot-password"
            className="text-brand-600 hover:text-brand-700 dark:text-brand-400 text-xs font-semibold"
          >
            Mot de passe oublié ?
          </Link>
        </div>

        <Button
          type="submit"
          variant="default"
          size="default"
          isLoading={isLoading}
          className="w-full py-3"
        >
          Se connecter
        </Button>
      </form>

      {/* Raccourcis de connexion rapide préconfigurés */}
      <div className="mt-6 pt-5 border-t border-gray-100 dark:border-gray-800">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2.5">
          Comptes de test préconfigurés :
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => selectAccount("roland.elenga@hsc-eglise.org", "Password123!")}
            className="w-full text-left p-2.5 rounded-lg border border-gray-200 dark:border-gray-700/80 hover:border-brand-500 dark:hover:border-brand-500 hover:bg-brand-50/50 dark:hover:bg-brand-500/5 transition-all text-xs flex items-center justify-between group"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <div>
                <span className="font-semibold text-gray-800 dark:text-gray-200 block">
                  Apôtre Roland ELENGA
                </span>
                <span className="text-[11px] text-gray-400">
                  Supervision Mondiale · Réseau Global
                </span>
              </div>
            </div>
            <span className="text-[11px] font-mono text-gray-400 group-hover:text-brand-600 dark:group-hover:text-brand-400">
              Password123!
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectAccount("chancel.niati@hsc-eglise.org", "Password123!")}
            className="w-full text-left p-2.5 rounded-lg border border-gray-200 dark:border-gray-700/80 hover:border-brand-500 dark:hover:border-brand-500 hover:bg-brand-50/50 dark:hover:bg-brand-500/5 transition-all text-xs flex items-center justify-between group"
          >
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <div>
                <span className="font-semibold text-gray-800 dark:text-gray-200 block">
                  Pasteur Chancel NIATI
                </span>
                <span className="text-[11px] text-gray-400">
                  Direction d&apos;Église · Mpita (Église Mère)
                </span>
              </div>
            </div>
            <span className="text-[11px] font-mono text-gray-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
              Password123!
            </span>
          </button>

          {/* Menu déroulant caché pour les autres départements et apps mobiles */}
          <div className="mt-1">
            <button
              type="button"
              onClick={() => setShowOtherAccounts((prev) => !prev)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
            >
              <span>Autres comptes préconfigurés (Départements &amp; Apps Mobiles)</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  showOtherAccounts ? "rotate-180 text-brand-600" : "text-gray-400"
                }`}
              />
            </button>

            {showOtherAccounts && (
              <div className="mt-2 max-h-72 overflow-y-auto pr-1 space-y-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/60 p-2.5">
                {OTHER_DEMO_ACCOUNTS.map((section) => (
                  <div key={section.group}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 px-1 mb-1.5">
                      {section.group}
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {section.items.map((acc) => {
                        const Icon = acc.icon;
                        return (
                          <button
                            key={acc.username}
                            type="button"
                            onClick={() => selectAccount(acc.username, "Password123!")}
                            className="w-full text-left p-2 rounded-lg bg-white dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700/80 hover:border-brand-500 dark:hover:border-brand-500 hover:bg-brand-50/40 dark:hover:bg-brand-500/10 transition-all text-xs flex items-center justify-between gap-2 group"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon className={`w-4 h-4 shrink-0 ${acc.color}`} />
                              <div className="min-w-0">
                                <span className="font-semibold text-gray-800 dark:text-gray-200 block truncate">
                                  {acc.label}
                                </span>
                                <span className="text-[10px] text-gray-400 block truncate">
                                  {acc.subtitle}
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-gray-400 shrink-0 group-hover:text-brand-600 dark:group-hover:text-brand-400">
                              {acc.username}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 text-center text-xs text-gray-400">
        <p>Connexion sécurisée par JWT · Multi-Tenancy Row-Level</p>
      </div>
    </div>
  );
}

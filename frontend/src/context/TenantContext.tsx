"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Campus } from "@/types/campus.types";
import { CurrentUser } from "@/types/auth.types";
import { campusesService } from "@/services/campuses.service";
import { authService } from "@/services/auth.service";

export type InterventionTarget =
  | "CAMPUS_ADMIN"
  | "FINANCES"
  | "PATRIMOINE"
  | "MEMBERS_ACCUEIL"
  | "CELLCO";

export interface InterventionMode {
  target: InterventionTarget;
  label: string;
}

interface TenantContextType {
  campuses: Campus[];
  currentCampus: Campus | null; // null represents Global Network (Réseau Mondial)
  currentCampusId: string; // "all" or specific campus id
  setCurrentCampusId: (id: string) => void;
  currentUser: CurrentUser | null;
  setCurrentUser: (user: CurrentUser | null) => void;
  isGlobalScope: boolean;
  isAuthLoading: boolean;
  interventionMode: InterventionMode | null;
  enterIntervention: (target: InterventionTarget, label: string, campusId?: string) => void;
  exitIntervention: () => void;
  initializeSession: () => Promise<CurrentUser | null>;
  clearSession: () => void;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

function getEffectiveRole(user: CurrentUser | null): string | null {
  if (!user) return null;
  return (
    user.effective_role ||
    (user.is_deputy && user.deputy_of_role ? user.deputy_of_role : user.role)
  );
}

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [currentCampusId, setCurrentCampusIdState] = useState<string>("all");
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [interventionMode, setInterventionMode] = useState<InterventionMode | null>(null);

  const syncScopeForUser = useCallback((user: CurrentUser | null, campusList: Campus[]) => {
    if (!user) {
      setCurrentCampusIdState("all");
      return;
    }
    const effRole = getEffectiveRole(user);

    if (effRole === "SUPER_SUPER_ADMIN") {
      const saved =
        typeof window !== "undefined" ? localStorage.getItem("hsc-active-campus") : null;
      const isValidSaved =
        saved === "all" ||
        (saved !== null && campusList.some((c) => String(c.id) === String(saved)));
      const nextId = isValidSaved && saved ? saved : "all";
      setCurrentCampusIdState(nextId);
      if (typeof window !== "undefined") {
        localStorage.setItem("hsc-active-campus", nextId);
      }
    } else if (user.campus_id) {
      const lockedId = String(user.campus_id);
      setCurrentCampusIdState(lockedId);
      if (typeof window !== "undefined") {
        localStorage.setItem("hsc-active-campus", lockedId);
      }
    } else {
      setCurrentCampusIdState("all");
    }
  }, []);

  const initializeSession = useCallback(async (): Promise<CurrentUser | null> => {
    setIsAuthLoading(true);
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
      if (!token) {
        setCurrentUser(null);
        setCampuses([]);
        setCurrentCampusIdState("all");
        setInterventionMode(null);
        return null;
      }

      const [user, campusList] = await Promise.all([
        authService.getCurrentUser(),
        campusesService.getCampuses(),
      ]);
      setCurrentUser(user);
      setCampuses(campusList);
      setInterventionMode(null);
      syncScopeForUser(user, campusList);
      return user;
    } catch (e) {
      console.error("Session invalide ou expirée:", e);
      authService.logout();
      setCurrentUser(null);
      setCampuses([]);
      setCurrentCampusIdState("all");
      setInterventionMode(null);
      return null;
    } finally {
      setIsAuthLoading(false);
    }
  }, [syncScopeForUser]);

  const clearSession = useCallback(() => {
    authService.logout();
    setCurrentUser(null);
    setCampuses([]);
    setCurrentCampusIdState("all");
    setInterventionMode(null);
    setIsAuthLoading(false);
  }, []);

  useEffect(() => {
    initializeSession();
  }, [initializeSession]);

  const setCurrentCampusId = useCallback(
    (id: string) => {
      const effRole = getEffectiveRole(currentUser);
      if (effRole !== "SUPER_SUPER_ADMIN") {
        return;
      }
      const strId = String(id);
      setCurrentCampusIdState(strId);
      if (typeof window !== "undefined") {
        localStorage.setItem("hsc-active-campus", strId);
      }
    },
    [currentUser]
  );

  const enterIntervention = useCallback(
    (target: InterventionTarget, label: string, campusId?: string) => {
      const effRole = getEffectiveRole(currentUser);
      if (effRole !== "SUPER_SUPER_ADMIN" && effRole !== "SUPER_ADMIN") {
        return;
      }
      if (effRole === "SUPER_SUPER_ADMIN" && campusId) {
        setCurrentCampusIdState(String(campusId));
        if (typeof window !== "undefined") {
          localStorage.setItem("hsc-active-campus", String(campusId));
        }
      }
      setInterventionMode({ target, label });
    },
    [currentUser]
  );

  const exitIntervention = useCallback(() => {
    setInterventionMode(null);
  }, []);

  const currentCampus =
    currentCampusId === "all"
      ? null
      : campuses.find((c) => String(c.id) === String(currentCampusId)) || null;

  const isGlobalScope =
    getEffectiveRole(currentUser) === "SUPER_SUPER_ADMIN" && currentCampusId === "all";

  return (
    <TenantContext.Provider
      value={{
        campuses,
        currentCampus,
        currentCampusId,
        setCurrentCampusId,
        currentUser,
        setCurrentUser,
        isGlobalScope,
        isAuthLoading,
        interventionMode,
        enterIntervention,
        exitIntervention,
        initializeSession,
        clearSession,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error("useTenant must be used within a TenantProvider");
  }
  return context;
}

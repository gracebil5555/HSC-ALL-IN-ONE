/**
 * useRole — hook centralisé pour les vérifications de rôle RBAC, périmètre
 * et délégation stricte par département côté frontend (Sections 4 à 11, 15, 20).
 */
import { useTenant } from "@/context/TenantContext";
import type { UserRole, GranularPermissionKey } from "@/types/auth.types";

export function useRole() {
  const { currentUser } = useTenant();
  const role: UserRole | null = (currentUser?.role as UserRole) ?? null;
  const isDeputyAccount = Boolean(currentUser?.is_deputy || role === "ADJOINT");
  const effectiveRole: UserRole | null =
    currentUser?.effective_role ??
    (isDeputyAccount && currentUser?.deputy_of_role
      ? currentUser.deputy_of_role
      : role);

  const delegated: string[] = Array.isArray(currentUser?.delegated_permissions)
    ? currentUser.delegated_permissions
    : [];

  // ── Niveaux directs et effectifs ────────────────────────────────────────────
  const isSuperSuperAdmin = effectiveRole === "SUPER_SUPER_ADMIN";
  const isSuperAdmin = effectiveRole === "SUPER_ADMIN";
  const isSuperAdminOrAbove = isSuperSuperAdmin || isSuperAdmin;
  const isAdminDept = effectiveRole === "ADMIN_DEPT";
  const isAdminOrAbove = isSuperAdminOrAbove || isAdminDept;
  const isAdjoint = isDeputyAccount;
  const isAdjointOrAbove = isAdminOrAbove || isAdjoint;
  const isMembre = role === "MEMBRE" && !isDeputyAccount;

  // ── Vérification des permissions granulaires (Section 15) ───────────────────
  const hasPermission = (perm: GranularPermissionKey | string): boolean => {
    if (!currentUser) return false;
    if (!isDeputyAccount && isAdminOrAbove) {
      return true;
    }
    if (delegated.includes("administrer")) return true;
    return delegated.includes(perm);
  };

  // ── Résolution stricte des Départements gérés par l'Admin Dept / Adjoint ────
  const rawCodes = Array.isArray(currentUser?.department_codes)
    ? currentUser.department_codes
    : [];
  const deptCodesFromList = (Array.isArray(currentUser?.administered_departments)
    ? currentUser.administered_departments
    : [])
    .map((d) => (d?.code || "").toUpperCase())
    .filter(Boolean);

  const resolvedDeptCodes = new Set<string>([
    ...rawCodes.map((c) => (c || "").toUpperCase()),
    ...deptCodesFromList,
  ]);

  // Fallback par mots-clés UNIQUEMENT si aucun département n'est lié en base
  if (resolvedDeptCodes.size === 0 && isAdminDept) {
    const titleLower = (currentUser?.title || "").toLowerCase();
    if (titleLower.includes("caisse") || titleLower.includes("financ") || titleLower.includes("trésor")) {
      resolvedDeptCodes.add("FINANCES");
    }
    if (titleLower.includes("patrimoine") || titleLower.includes("logist") || titleLower.includes("stock")) {
      resolvedDeptCodes.add("PATRIMOINE");
    }
    if (titleLower.includes("chorale") || titleLower.includes("louange") || titleLower.includes("musique") || titleLower.includes("chant")) {
      resolvedDeptCodes.add("CHORALE");
    }
    if (titleLower.includes("accueil") || titleLower.includes("protocole")) {
      resolvedDeptCodes.add("ACCUEIL");
    }
    if (titleLower.includes("social") || titleLower.includes("entraide")) {
      resolvedDeptCodes.add("SOCIAL");
    }
    if (titleLower.includes("secrétariat") || titleLower.includes("secretariat")) {
      resolvedDeptCodes.add("SECRETARIAT");
    }
    if (titleLower.includes("brigade") || titleLower.includes("gdc") || titleLower.includes("cellco")) {
      resolvedDeptCodes.add("BRIGADE");
    }
    if (titleLower.includes("jeunesse")) {
      resolvedDeptCodes.add("JEUNESSE");
    }
    if (titleLower.includes("communication") || titleLower.includes("média")) {
      resolvedDeptCodes.add("COMMUNICATION");
    }
    if (titleLower.includes("évangélisation") || titleLower.includes("evangelisation")) {
      resolvedDeptCodes.add("EVANGELISATION");
    }
  }

  const departmentCodes = Array.from(resolvedDeptCodes);

  // Flags isolés par département (zéro confusion entre départements)
  const isFinanceDept = departmentCodes.includes("FINANCES");
  const isPatrimoineDept = departmentCodes.includes("PATRIMOINE");
  const isChoraleDept = departmentCodes.includes("CHORALE");
  const isSocialDept = departmentCodes.includes("SOCIAL");
  const isAccueilDept = departmentCodes.includes("ACCUEIL");
  const isSecretariatDept = departmentCodes.includes("SECRETARIAT");
  const isCommunicationDept = departmentCodes.includes("COMMUNICATION");
  const isJeunesseDept = departmentCodes.includes("JEUNESSE");
  const isEvangelisationDept = departmentCodes.includes("EVANGELISATION");
  const isBrigadeDept = departmentCodes.some((c) => ["BRIGADE", "GDC"].includes(c));

  // Compatibilité pour les zones Accueil/Secrétariat/Social
  const isAccueilSocialSecDept = isAccueilDept || isSocialDept || isSecretariatDept;

  // ── Scope vue ───────────────────────────────────────────────────────────────
  const hasGlobalScope = isSuperSuperAdmin;

  // ── Permissions fonctionnelles strictes par département ─────────────────────
  const canCreateExtension =
    isSuperSuperAdmin && (!isDeputyAccount || hasPermission("creer") || hasPermission("administrer"));

  const canManageDepartments =
    isSuperAdminOrAbove && (hasPermission("creer") || hasPermission("modifier") || hasPermission("administrer"));

  const canAssignDeputy =
    !isDeputyAccount && (isSuperSuperAdmin || isSuperAdmin || isAdminDept);

  // Membres : uniquement pour les départements qui gèrent des personnes (jamais Finances ni Patrimoine)
  const canViewMembers =
    (isSuperAdminOrAbove ||
      isAccueilDept ||
      isSecretariatDept ||
      isSocialDept ||
      isBrigadeDept ||
      isChoraleDept ||
      isJeunesseDept ||
      isEvangelisationDept) &&
    hasPermission("voir");

  const canManageMembers =
    (isSuperAdminOrAbove ||
      isAccueilDept ||
      isSecretariatDept ||
      isBrigadeDept ||
      isChoraleDept ||
      isJeunesseDept ||
      isEvangelisationDept) &&
    (hasPermission("creer") || hasPermission("modifier"));

  // Finances : strictement Finances + Direction
  const canViewFinances =
    (isSuperAdminOrAbove || isFinanceDept) && hasPermission("voir");

  const canManageFinances =
    (isSuperAdminOrAbove || isFinanceDept) &&
    (hasPermission("creer") || hasPermission("modifier") || hasPermission("valider"));

  const canApproveVouchers =
    isSuperAdminOrAbove && hasPermission("valider");

  const canDisburseVouchers =
    (isSuperAdminOrAbove || isFinanceDept) && hasPermission("valider");

  // Patrimoine : strictement Patrimoine + Direction
  const canViewPatrimoine =
    (isSuperAdminOrAbove || isPatrimoineDept) && hasPermission("voir");

  const canManagePatrimoine =
    (isSuperAdminOrAbove || isPatrimoineDept) &&
    (hasPermission("creer") || hasPermission("modifier"));

  // Cellco / Brigades : strictement Cellco/GDC + Direction (et Accueil/Secrétariat pour l'affectation)
  const canViewBrigades =
    (isSuperAdminOrAbove || isBrigadeDept || isAccueilDept || isSecretariatDept) &&
    hasPermission("voir");

  // Assimilation : Accueil, Secrétariat, Évangélisation, Direction
  const canViewAssimilation =
    (isSuperAdminOrAbove || isAccueilDept || isSecretariatDept || isEvangelisationDept) &&
    hasPermission("voir");

  // Transferts inter-églises : Secrétariat, Accueil, Direction
  const canViewTransfers =
    (isSuperAdminOrAbove || isSecretariatDept || isAccueilDept) && hasPermission("voir");

  // Alertes pastorales & cas sociaux : Social, Cellco/GDC, Accueil, Secrétariat, Direction (jamais Finances/Patrimoine/Chorale)
  const canViewAlerts =
    (isSuperAdminOrAbove || isSocialDept || isBrigadeDept || isAccueilDept || isSecretariatDept) &&
    hasPermission("voir");

  // Communications (SMS / WhatsApp / Email) : Communication, Secrétariat, Accueil, Direction
  const canViewCommunications =
    (isSuperAdminOrAbove || isCommunicationDept || isSecretariatDept || isAccueilDept) &&
    hasPermission("voir");

  const canViewNetworkReports = isSuperSuperAdmin && hasPermission("voir");
  const canViewCampusReports = isSuperAdminOrAbove && hasPermission("voir");
  const canManageUsers =
    isSuperAdminOrAbove && (hasPermission("creer") || hasPermission("administrer"));

  return {
    role,
    effectiveRole,
    isDeputyAccount,
    // Booléens de niveau
    isSuperSuperAdmin,
    isSuperAdmin,
    isSuperAdminOrAbove,
    isAdminDept,
    isAdminOrAbove,
    isAdjoint,
    isAdjointOrAbove,
    isMembre,
    // Départements spécifiques (strictement isolés)
    departmentCodes,
    isFinanceDept,
    isPatrimoineDept,
    isChoraleDept,
    isSocialDept,
    isAccueilDept,
    isSecretariatDept,
    isCommunicationDept,
    isJeunesseDept,
    isEvangelisationDept,
    isAccueilSocialSecDept,
    isBrigadeDept,
    // Scope
    hasGlobalScope,
    // Permissions fonctionnelles
    canCreateExtension,
    canManageDepartments,
    canAssignDeputy,
    canViewMembers,
    canManageMembers,
    canViewFinances,
    canManageFinances,
    canApproveVouchers,
    canDisburseVouchers,
    canViewPatrimoine,
    canManagePatrimoine,
    canViewBrigades,
    canViewAssimilation,
    canViewTransfers,
    canViewAlerts,
    canViewCommunications,
    canViewNetworkReports,
    canViewCampusReports,
    canManageUsers,
    hasPermission,
  };
}

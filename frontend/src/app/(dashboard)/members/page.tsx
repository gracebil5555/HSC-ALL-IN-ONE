"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useTenant } from "@/context/TenantContext";
import { useRole } from "@/hooks/useRole";
import {
  membersService,
  DEFAULT_ECCLESIAL_FUNCTIONS,
  DEFAULT_MEMBER_STATUSES,
} from "@/services/members.service";
import { mobileService } from "@/services/mobile.service";
import { Member } from "@/types/member.types";
import { PageHeader } from "@/components/layout/PageHeader";
import { TableContainer, TableHead, TableHeaderCell, TableBody, TableRow, TableCell } from "@/components/ui/Table";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  UserPlus,
  Search,
  Phone,
  MessageCircle,
  Eye,
  CheckCircle2,
  XCircle,
  Settings2,
  Send,
} from "lucide-react";
import { CatalogConfigModal } from "@/components/users/CatalogConfigModal";

export default function MembersPage() {
  const { currentCampusId } = useTenant();
  const { canManageMembers, hasPermission, isSuperSuperAdmin, isSuperAdminOrAbove, isAccueilSocialSecDept } = useRole();
  const canDelegateCellco = isSuperAdminOrAbove || isAccueilSocialSecDept;

  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [cellcos, setCellcos] = useState<{ id: number; name: string }[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetCellcoId, setTargetCellcoId] = useState<string>("");
  const [isDelegating, setIsDelegating] = useState(false);
  const [delegationMsg, setDelegationMsg] = useState<string>("");

  const [search, setSearch] = useState("");
  const [brigadeFilter, setBrigadeFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [functionFilter, setFunctionFilter] = useState<string>("all");
  const [ecclesialFunctions, setEcclesialFunctions] = useState(DEFAULT_ECCLESIAL_FUNCTIONS);
  const [memberStatuses, setMemberStatuses] = useState(DEFAULT_MEMBER_STATUSES);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    membersService.getEcclesialFunctions().then((items) => {
      if (items.length > 0) setEcclesialFunctions(items.map((i) => ({ code: i.code, label: i.label })));
    });
    membersService.getMemberStatuses().then((items) => {
      if (items.length > 0) setMemberStatuses(items.map((i) => ({ code: i.code, label: i.label, color: i.color })));
    });
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const [membersData, brigadesData] = await Promise.all([
      membersService.getMembers(currentCampusId),
      membersService.getBrigades(currentCampusId),
    ]);
    setMembers(membersData);
    setCellcos(Array.isArray(brigadesData) ? brigadesData.map((b: any) => ({ id: Number(b.id), name: b.name })) : []);
    setIsLoading(false);
  }, [currentCampusId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDelegateToCellco = async () => {
    if (selectedIds.length === 0 || !targetCellcoId) return;
    setIsDelegating(true);
    setDelegationMsg("");
    try {
      const res = await mobileService.delegateMembersToCellco({
        member_ids: selectedIds.map((id) => Number(id)),
        brigade_id: targetCellcoId === "NONE" ? null : Number(targetCellcoId),
      });
      setDelegationMsg(res.detail || `${selectedIds.length} membre(s) délégué(s) vers la Cellco / GDC.`);
      setSelectedIds([]);
      await loadData();
    } catch {
      alert("Erreur lors de la délégation des membres vers la Cellco / GDC.");
    } finally {
      setIsDelegating(false);
    }
  };

  const filteredMembers = members.filter((m) => {
    const query = search.toLowerCase();
    const matchesSearch =
      (m.first_name || "").toLowerCase().includes(query) ||
      (m.last_name || "").toLowerCase().includes(query) ||
      (m.residential_area || "").toLowerCase().includes(query) ||
      (m.phone || "").includes(query);

    const matchesBrigade =
      brigadeFilter === "all"
        ? true
        : brigadeFilter === "unassigned"
        ? !m.brigade_id && !m.brigade_name
        : Boolean(m.brigade_id || m.brigade_name);

    const matchesStage = stageFilter === "all" ? true : m.assimilation_stage === stageFilter;
    const matchesStatus = statusFilter === "all" ? true : m.status === statusFilter;
    const matchesFunction = functionFilter === "all" ? true : m.ecclesial_function === functionFilter;

    return matchesSearch && matchesBrigade && matchesStage && matchesStatus && matchesFunction;
  });

  const getStageBadge = (stage: Member["assimilation_stage"]) => {
    switch (stage) {
      case "ACCUEIL":
        return <Badge variant="light" color="warning" size="sm">1. Accueil</Badge>;
      case "MODULE_1":
        return <Badge variant="light" color="primary" size="sm">2. Module 1</Badge>;
      case "MODULE_2":
        return <Badge variant="light" color="info" size="sm">3. Module 2</Badge>;
      case "BAPTEME":
        return <Badge variant="light" color="primary" size="sm">4. Baptême</Badge>;
      case "INTEGRE":
        return <Badge variant="light" color="success" size="sm">5. Intégré</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Répertoire Général des Membres"
        description="Liste complète des fidèles de l'église, délégation vers les Cellco / GDC et suivi spirituel"
        breadcrumbs={[{ label: "Membres" }]}
        action={
          <div className="flex items-center gap-2">
            {isSuperSuperAdmin && (
              <Button
                variant="outline"
                size="default"
                onClick={() => setIsCatalogModalOpen(true)}
              >
                <Settings2 className="w-4 h-4 mr-2" />
                Fonctions & Statuts
              </Button>
            )}
            {canManageMembers && hasPermission("creer") && (
              <Link href="/members/new">
                <Button variant="default" size="default">
                  <UserPlus className="w-4 h-4 mr-2" />
                  Nouveau Membre
                </Button>
              </Link>
            )}
          </div>
        }
      />

      {delegationMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {delegationMsg}
        </div>
      )}

      {/* Barre de délégation vers Cellco / GDC (Direction d'Église & Accueil) */}
      {canDelegateCellco && selectedIds.length > 0 && (
        <div className="rounded-2xl border border-brand-300 bg-brand-50/80 dark:border-brand-500/40 dark:bg-brand-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-brand-900 dark:text-brand-200">
            {selectedIds.length} membre(s) sélectionné(s) pour délégation vers une Cellco / GDC
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetCellcoId}
              onChange={(e) => setTargetCellcoId(e.target.value)}
              className="h-9 px-3 text-xs rounded-lg border border-brand-200 dark:border-brand-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-white"
            >
              <option value="">-- Choisir la Cellco / GDC --</option>
              {cellcos.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
              <option value="NONE">Retirer de la Cellco / GDC</option>
            </select>
            <Button
              size="sm"
              variant="default"
              disabled={!targetCellcoId || isDelegating}
              onClick={handleDelegateToCellco}
            >
              <Send className="w-3.5 h-3.5 mr-1.5" />
              {isDelegating ? "Délégation…" : "Déléguer vers Cellco / GDC"}
            </Button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03] shadow-theme-xs">
        <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Rechercher par nom, téléphone, quartier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-gray-500 bg-gray-50 dark:bg-gray-800 p-1 rounded-lg border border-gray-200 dark:border-gray-700">
              <span className="font-semibold px-2 text-gray-700 dark:text-gray-300">Cellco / GDC :</span>
              <button
                onClick={() => setBrigadeFilter("all")}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  brigadeFilter === "all" ? "bg-white dark:bg-gray-700 font-bold shadow-xs text-brand-600 dark:text-white" : ""
                }`}
              >
                Toutes
              </button>
              <button
                onClick={() => setBrigadeFilter("assigned")}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  brigadeFilter === "assigned" ? "bg-white dark:bg-gray-700 font-bold shadow-xs text-brand-600 dark:text-white" : ""
                }`}
              >
                Délégués
              </button>
              <button
                onClick={() => setBrigadeFilter("unassigned")}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  brigadeFilter === "unassigned" ? "bg-white dark:bg-gray-700 font-bold shadow-xs text-error-600 dark:text-error-400" : ""
                }`}
              >
                Non affectés
              </button>
            </div>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="h-10 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-gray-700 dark:text-gray-300 shadow-theme-xs"
            >
              <option value="all">Toutes étapes d&apos;assimilation</option>
              <option value="ACCUEIL">1. Accueil</option>
              <option value="MODULE_1">2. Module 1</option>
              <option value="MODULE_2">3. Module 2</option>
              <option value="BAPTEME">4. Candidat Baptême</option>
              <option value="INTEGRE">5. Intégré Département</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-gray-700 dark:text-gray-300 shadow-theme-xs"
            >
              <option value="all">Tous les statuts</option>
              {memberStatuses.map((st) => (
                <option key={st.code} value={st.code}>{st.label}</option>
              ))}
            </select>

            <select
              value={functionFilter}
              onChange={(e) => setFunctionFilter(e.target.value)}
              className="h-10 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-gray-700 dark:text-gray-300 shadow-theme-xs"
            >
              <option value="all">Toutes fonctions ecclésiales</option>
              {ecclesialFunctions.map((fn) => (
                <option key={fn.code} value={fn.code}>{fn.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Members DataTable */}
      <TableContainer>
        <TableHead>
          {canDelegateCellco && <TableHeaderCell className="w-10">Sél.</TableHeaderCell>}
          <TableHeaderCell>Fidèle / Quartier</TableHeaderCell>
          <TableHeaderCell>Contacts</TableHeaderCell>
          <TableHeaderCell>Cellco / GDC</TableHeaderCell>
          <TableHeaderCell>Département</TableHeaderCell>
          <TableHeaderCell>Assimilation</TableHeaderCell>
          <TableHeaderCell>Baptême</TableHeaderCell>
          <TableHeaderCell className="text-right">Actions</TableHeaderCell>
        </TableHead>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={canDelegateCellco ? 8 : 7} className="text-center py-12 text-gray-400">
                Chargement des fidèles...
              </TableCell>
            </TableRow>
          ) : filteredMembers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={canDelegateCellco ? 8 : 7} className="text-center py-12 text-gray-400">
                Aucun membre trouvé correspondant à ces filtres.
              </TableCell>
            </TableRow>
          ) : (
            filteredMembers.map((member) => {
              const idStr = String(member.id);
              return (
                <TableRow key={member.id}>
                  {canDelegateCellco && (
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(idStr)}
                        onChange={() => toggleSelect(idStr)}
                        className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                        aria-label={`Sélectionner ${member.first_name} ${member.last_name}`}
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-brand-100 dark:bg-gray-800 shrink-0 border border-gray-200 dark:border-gray-700">
                        {member.avatar ? (
                          <img
                            src={member.avatar}
                            alt={`${member.first_name} ${member.last_name}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center font-bold text-xs text-brand-600">
                            {member.first_name?.[0] || ""}
                            {member.last_name?.[0] || ""}
                          </div>
                        )}
                      </div>
                      <div>
                        <Link
                          href={`/members/detail?id=${member.id}`}
                          className="font-semibold text-gray-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400 block transition-colors"
                        >
                          {member.first_name} {member.last_name}
                        </Link>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {member.residential_area || "—"}
                        </span>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-col gap-1 text-xs">
                      <a
                        href={`tel:${member.phone}`}
                        className="flex items-center gap-1.5 text-gray-600 hover:text-gray-900 dark:text-gray-300"
                      >
                        <Phone className="w-3 h-3 text-gray-400" />
                        {member.phone}
                      </a>
                      {member.whatsapp && (
                        <a
                          href={`https://wa.me/${member.whatsapp.replace(/[^0-9]/g, "")}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 text-success-600 hover:text-success-700 font-medium"
                        >
                          <MessageCircle className="w-3 h-3 text-success-500" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    {member.brigade_name ? (
                      <Badge variant="light" color="primary" size="sm">
                        {member.brigade_name}
                      </Badge>
                    ) : (
                      <Badge variant="light" color="light" size="sm" className="border border-dashed border-gray-300 dark:border-gray-700 text-gray-500">
                        Non affecté
                      </Badge>
                    )}
                  </TableCell>

                  <TableCell>
                    <span className="text-xs text-gray-700 dark:text-gray-300">
                      {member.department_name || "—"}
                    </span>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-1">
                      {getStageBadge(member.assimilation_stage)}
                      <span className="block text-[10px] text-gray-400">
                        Progression : {member.assimilation_progress}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell>
                    {member.is_baptized ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success-600 dark:text-success-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Baptisé
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                        <XCircle className="w-3.5 h-3.5" />
                        Non baptisé
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-right">
                    <Link href={`/members/detail?id=${member.id}`}>
                      <Button variant="outline" size="sm" className="h-8 px-3">
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        Détail
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </TableContainer>

      <CatalogConfigModal
        isOpen={isCatalogModalOpen}
        onClose={() => setIsCatalogModalOpen(false)}
        onUpdated={() => {
          membersService.getEcclesialFunctions().then((items) => {
            if (items.length > 0) setEcclesialFunctions(items.map((i) => ({ code: i.code, label: i.label })));
          });
          membersService.getMemberStatuses().then((items) => {
            if (items.length > 0) setMemberStatuses(items.map((i) => ({ code: i.code, label: i.label, color: i.color })));
          });
        }}
      />
    </div>
  );
}

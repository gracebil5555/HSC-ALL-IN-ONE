"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useTenant } from "@/context/TenantContext";
import { useRole } from "@/hooks/useRole";
import {
  patrimoineService,
  MonthlyInventoryItem,
} from "@/services/patrimoine.service";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, ComponentCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/Table";
import { ClipboardCheck, PlusCircle, CheckCircle2, Send } from "lucide-react";

export default function MonthlyInventoriesPage() {
  const { currentCampusId, campuses } = useTenant();
  const { isSuperAdminOrAbove, canManagePatrimoine } = useRole();

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [inventories, setInventories] = useState<MonthlyInventoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [monthYear, setMonthYear] = useState(currentMonth);
  const [countsDraft, setCountsDraft] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string>("");

  const loadInventories = useCallback(async () => {
    setIsLoading(true);
    const data = await patrimoineService.getInventories(currentCampusId);
    setInventories(data);
    if (data.length > 0 && !selectedId) {
      setSelectedId(data[0].id);
    }
    setIsLoading(false);
  }, [currentCampusId, selectedId]);

  useEffect(() => {
    loadInventories();
  }, [loadInventories]);

  const activeInventory = inventories.find((i) => i.id === selectedId) || inventories[0] || null;

  useEffect(() => {
    if (!activeInventory) return;
    const draft: Record<number, string> = {};
    for (const line of activeInventory.lines || []) {
      draft[line.id] =
        line.counted_quantity !== null && line.counted_quantity !== undefined
          ? String(line.counted_quantity)
          : String(line.theoretical_quantity);
    }
    setCountsDraft(draft);
  }, [activeInventory?.id]);

  const handleStartInventory = async () => {
    setIsSaving(true);
    setMessage("");
    try {
      const campusNum =
        currentCampusId !== "all"
          ? Number(currentCampusId)
          : campuses[0]?.id
          ? Number(campuses[0].id)
          : undefined;
      const created = await patrimoineService.createInventory({
        month_year: monthYear,
        campus: campusNum,
      });
      setSelectedId(created.id);
      setMessage(`Session d'inventaire ${created.month_year} créée avec ${created.lines?.length || 0} article(s).`);
      await loadInventories();
    } catch (err: any) {
      alert(err?.response?.data?.non_field_errors?.[0] || "Une session existe déjà pour ce mois sur ce campus.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitCounts = async () => {
    if (!activeInventory) return;
    setIsSaving(true);
    setMessage("");
    try {
      const lines = (activeInventory.lines || []).map((line) => ({
        id: line.id,
        counted_quantity: Math.max(0, parseInt(countsDraft[line.id] ?? "0", 10) || 0),
      }));
      await patrimoineService.submitInventory(activeInventory.id, { lines });
      setMessage("Comptage physique soumis pour validation par la Direction d'Église.");
      await loadInventories();
    } catch {
      alert("Erreur lors de la soumission du comptage.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleValidate = async () => {
    if (!activeInventory) return;
    if (!confirm("Confirmer la validation pastorale et l'ajustement automatique des stocks ?")) return;
    setIsSaving(true);
    setMessage("");
    try {
      await patrimoineService.validateInventory(activeInventory.id, true);
      setMessage("Inventaire mensuel validé et clôturé : les écarts ont été ajustés en stock.");
      await loadInventories();
    } catch {
      alert("Erreur lors de la validation de l'inventaire.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clôture d'Inventaire Mensuel"
        description="Rapprochement physique des consommables, calcul automatique des écarts et validation par la Direction d'Église."
        breadcrumbs={[{ label: "Patrimoine", href: "/patrimoine/assets" }, { label: "Inventaire Mensuel" }]}
        action={
          canManagePatrimoine && (
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={monthYear}
                onChange={(e) => setMonthYear(e.target.value)}
                className="h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
              />
              <Button variant="default" size="default" isLoading={isSaving} onClick={handleStartInventory}>
                <PlusCircle className="w-4 h-4 mr-1.5" />
                Démarrer Inventaire
              </Button>
            </div>
          )
        }
      />

      {message && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Liste des sessions mensuelles */}
        <div className="lg:col-span-4 space-y-3">
          <Card className="p-4 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-brand-500" />
              Sessions d&apos;Inventaire ({inventories.length})
            </h3>
            {isLoading ? (
              <p className="text-xs text-gray-400 py-4 text-center">Chargement…</p>
            ) : inventories.length === 0 ? (
              <p className="text-xs text-gray-400 py-4 text-center">
                Aucune session créée. Démarrez l&apos;inventaire du mois en cours.
              </p>
            ) : (
              <div className="space-y-2">
                {inventories.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedId(inv.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors ${
                      activeInventory?.id === inv.id
                        ? "border-brand-500 bg-brand-50/60 dark:bg-brand-500/15"
                        : "border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{inv.month_year}</span>
                      <Badge
                        variant="light"
                        color={
                          inv.status === "VALIDATED_PASTOR"
                            ? "success"
                            : inv.status === "SUBMITTED"
                            ? "info"
                            : "warning"
                        }
                        size="sm"
                      >
                        {inv.status_display || inv.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">
                      {inv.campus_name || "Campus"} · {inv.lines?.length || 0} article(s) ·{" "}
                      {inv.total_discrepancies} écart(s)
                    </p>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Détail & comptage physique */}
        <div className="lg:col-span-8">
          {!activeInventory ? (
            <Card className="p-10 text-center text-xs text-gray-400">
              Sélectionnez ou démarrez une session d&apos;inventaire mensuel.
            </Card>
          ) : (
            <ComponentCard
              title={`Inventaire ${activeInventory.month_year} — ${activeInventory.campus_name || ""}`}
              desc={`Statut : ${activeInventory.status_display || activeInventory.status}`}
              action={
                <div className="flex items-center gap-2">
                  {activeInventory.status !== "VALIDATED_PASTOR" && canManagePatrimoine && (
                    <Button variant="outline" size="sm" isLoading={isSaving} onClick={handleSubmitCounts}>
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Soumettre le comptage
                    </Button>
                  )}
                  {activeInventory.status !== "VALIDATED_PASTOR" && isSuperAdminOrAbove && (
                    <Button variant="default" size="sm" isLoading={isSaving} onClick={handleValidate}>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                      Valider &amp; Clôturer
                    </Button>
                  )}
                </div>
              }
            >
              <TableContainer>
                <TableHead>
                  <TableHeaderCell>Article consommable</TableHeaderCell>
                  <TableHeaderCell>Stock théorique</TableHeaderCell>
                  <TableHeaderCell>Quantité comptée</TableHeaderCell>
                  <TableHeaderCell>Écart</TableHeaderCell>
                </TableHead>
                <TableBody>
                  {(activeInventory.lines || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-gray-400">
                        Aucun article consommable enregistré sur ce campus.
                      </TableCell>
                    </TableRow>
                  ) : (
                    activeInventory.lines.map((line) => {
                      const rawCount = parseInt(countsDraft[line.id] ?? String(line.theoretical_quantity), 10) || 0;
                      const diff = rawCount - line.theoretical_quantity;
                      return (
                        <TableRow key={line.id}>
                          <TableCell>
                            <span className="text-xs font-semibold">{line.consumable_name}</span>
                            <span className="block text-[10px] text-gray-400">{line.unit_measure}</span>
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-mono font-bold">{line.theoretical_quantity}</span>
                          </TableCell>
                          <TableCell>
                            {activeInventory.status === "VALIDATED_PASTOR" ? (
                              <span className="text-xs font-mono font-bold">
                                {line.counted_quantity ?? line.theoretical_quantity}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                value={countsDraft[line.id] ?? ""}
                                onChange={(e) =>
                                  setCountsDraft((prev) => ({ ...prev, [line.id]: e.target.value }))
                                }
                                className="w-24 h-8 px-2 text-xs font-mono rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                              />
                            )}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`text-xs font-mono font-bold ${
                                diff === 0
                                  ? "text-emerald-600"
                                  : diff < 0
                                  ? "text-rose-600"
                                  : "text-blue-600"
                              }`}
                            >
                              {diff > 0 ? `+${diff}` : diff}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </TableContainer>
            </ComponentCard>
          )}
        </div>
      </div>
    </div>
  );
}

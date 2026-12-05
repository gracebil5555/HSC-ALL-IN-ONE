"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useTenant } from "@/context/TenantContext";
import { useRole } from "@/hooks/useRole";
import { directoryService } from "@/services/directory.service";
import { membersService } from "@/services/members.service";
import {
  BusinessProfile,
  NetworkProfileType,
  BusinessDomain,
  LegalStatus,
} from "@/types/directory.types";
import { Member } from "@/types/member.types";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  Briefcase,
  Search,
  MessageCircle,
  PlusCircle,
  FileText,
  Globe2,
  Building2,
  UserCheck,
} from "lucide-react";

const PROFILE_TYPES: { value: NetworkProfileType; label: string }[] = [
  { value: "ENTREPRENEUR", label: "Entrepreneur / Entreprise" },
  { value: "JOB_SEEKER", label: "Chercheur d'emploi (CV)" },
  { value: "FREELANCE", label: "Freelance / Indépendant" },
];

const DOMAINS: { value: BusinessDomain; label: string }[] = [
  { value: "ADMIN", label: "Administratif & Gestion" },
  { value: "DIGITAL", label: "Numérique, IT & Tech" },
  { value: "INDUSTRY", label: "Industrie, BTP & Technique" },
  { value: "COMMERCE", label: "Commerce & Distribution" },
  { value: "FINANCE", label: "Finances, Comptabilité & Droit" },
  { value: "HEALTH", label: "Santé & Social" },
  { value: "EDUCATION", label: "Éducation & Formation" },
  { value: "AGRO", label: "Agriculture & Élevage" },
  { value: "ART_MEDIA", label: "Arts, Médias & Événementiel" },
  { value: "OTHER", label: "Autre domaine" },
];

const LEGAL_STATUSES: { value: LegalStatus; label: string }[] = [
  { value: "FORMAL", label: "Entreprise formelle (immatriculée)" },
  { value: "INFORMAL", label: "Activité informelle / En structuration" },
  { value: "FREELANCE", label: "Freelance / Indépendant" },
  { value: "NOT_APPLICABLE", label: "Profil CV / Emploi" },
];

export default function DirectoryPage() {
  const { currentCampusId, campuses } = useTenant();
  const { isSuperAdminOrAbove, isAdminDept } = useRole();
  const canCreate = isSuperAdminOrAbove || isAdminDept;

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [scope, setScope] = useState<"global" | "campus">("global");
  const [search, setSearch] = useState("");
  const [profileTypeFilter, setProfileTypeFilter] = useState("ALL");
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [legalStatusFilter, setLegalStatusFilter] = useState("ALL");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    member: "",
    business_name: "",
    profile_type: "ENTREPRENEUR" as NetworkProfileType,
    domain: "DIGITAL" as BusinessDomain,
    legal_status: "INFORMAL" as LegalStatus,
    description: "",
    skills_summary: "",
    experience_years: 0,
    cv_url: "",
    whatsapp_number: "",
  });

  const loadProfiles = useCallback(async () => {
    setIsLoading(true);
    const data = await directoryService.getBusinesses(currentCampusId, {
      scope,
      profile_type: profileTypeFilter,
      domain: domainFilter,
      legal_status: legalStatusFilter,
      q: search,
    });
    setProfiles(data);
    setIsLoading(false);
  }, [currentCampusId, scope, profileTypeFilter, domainFilter, legalStatusFilter, search]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (canCreate) {
      membersService.getMembers(currentCampusId).then(setMembers);
    }
  }, [canCreate, currentCampusId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.member || !form.business_name.trim() || !form.whatsapp_number.trim()) return;

    setIsSubmitting(true);
    try {
      const activeCampus =
        currentCampusId !== "all"
          ? Number(currentCampusId)
          : campuses[0]?.id
          ? Number(campuses[0].id)
          : 1;

      await directoryService.createBusiness({
        member: Number(form.member),
        campus: activeCampus,
        business_name: form.business_name.trim(),
        profile_type: form.profile_type,
        domain: form.domain,
        legal_status:
          form.profile_type === "JOB_SEEKER" ? "NOT_APPLICABLE" : form.legal_status,
        description: form.description.trim() || form.business_name.trim(),
        skills_summary: form.skills_summary.trim(),
        experience_years: Number(form.experience_years) || 0,
        cv_url: form.cv_url.trim() || undefined,
        whatsapp_number: form.whatsapp_number.trim(),
        is_public: true,
      });

      setIsModalOpen(false);
      setForm({
        member: "",
        business_name: "",
        profile_type: "ENTREPRENEUR",
        domain: "DIGITAL",
        legal_status: "INFORMAL",
        description: "",
        skills_summary: "",
        experience_years: 0,
        cv_url: "",
        whatsapp_number: "",
      });
      await loadProfiles();
    } catch {
      alert("Erreur lors de l'enregistrement du profil dans le Réseau d'Affaires.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const entrepreneursCount = profiles.filter((p) => p.profile_type === "ENTREPRENEUR").length;
  const jobSeekersCount = profiles.filter((p) => p.profile_type === "JOB_SEEKER").length;
  const freelancesCount = profiles.filter((p) => p.profile_type === "FREELANCE").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Réseau d'Affaires, Entrepreneurs & Base CV"
        description="Répertoire mondial HSC des entrepreneurs (formels & informels), freelances et chercheurs d'emploi classés par domaine métier."
        breadcrumbs={[{ label: "Réseau d'Affaires & CV" }]}
        action={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-1 text-xs">
              <button
                type="button"
                onClick={() => setScope("global")}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
                  scope === "global"
                    ? "bg-brand-600 text-white"
                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400"
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                Réseau Mondial
              </button>
              <button
                type="button"
                onClick={() => setScope("campus")}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
                  scope === "campus"
                    ? "bg-brand-600 text-white"
                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Mon Campus
              </button>
            </div>
            {canCreate && (
              <Button variant="default" size="default" onClick={() => setIsModalOpen(true)}>
                <PlusCircle className="w-4 h-4 mr-1.5" />
                + Ajouter un Profil / CV
              </Button>
            )}
          </div>
        }
      />

      {/* Compteurs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Entrepreneurs & Entreprises</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-0.5">{entrepreneursCount}</p>
          </div>
          <Briefcase className="w-6 h-6 text-brand-500" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Chercheurs d&apos;emploi (Base CV)</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-0.5">{jobSeekersCount}</p>
          </div>
          <FileText className="w-6 h-6 text-indigo-500" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Freelances & Indépendants</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-0.5">{freelancesCount}</p>
          </div>
          <UserCheck className="w-6 h-6 text-emerald-500" />
        </Card>
      </div>

      {/* Barre de filtres */}
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Rechercher un CV, métier, compétence…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={profileTypeFilter}
          onChange={(e) => setProfileTypeFilter(e.target.value)}
          className="h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200"
        >
          <option value="ALL">Tous types de profils</option>
          {PROFILE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200"
        >
          <option value="ALL">Tous domaines métiers</option>
          {DOMAINS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
        <select
          value={legalStatusFilter}
          onChange={(e) => setLegalStatusFilter(e.target.value)}
          className="h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200"
        >
          <option value="ALL">Tous statuts (Formel / Informel / CV)</option>
          {LEGAL_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      {/* Grille de profils */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-gray-400">
          Chargement du Réseau d&apos;Affaires & Base CV…
        </div>
      ) : profiles.length === 0 ? (
        <Card className="p-10 text-center text-xs text-gray-500">
          Aucun profil ou CV enregistré pour ces critères.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {profiles.map((p) => (
            <Card key={p.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                      {p.business_name}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {p.member_name} {p.campus_name ? `· ${p.campus_name}` : ""}
                    </p>
                  </div>
                  <Badge
                    variant="light"
                    color={
                      p.profile_type === "JOB_SEEKER"
                        ? "info"
                        : p.profile_type === "FREELANCE"
                        ? "warning"
                        : "primary"
                    }
                    size="sm"
                  >
                    {p.profile_type_display || p.profile_type}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="light" color="light" size="sm">
                    {p.domain_display || p.domain}
                  </Badge>
                  {p.legal_status_display && (
                    <Badge variant="light" color="success" size="sm">
                      {p.legal_status_display}
                    </Badge>
                  )}
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  {p.description}
                </p>

                {p.skills_summary && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    <strong className="text-gray-700 dark:text-gray-200">Compétences :</strong>{" "}
                    {p.skills_summary}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2">
                {p.cv_url && (
                  <a
                    href={p.cv_url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-xl border border-brand-200 dark:border-brand-700 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors"
                  >
                    Voir CV
                  </a>
                )}
                <a
                  href={p.whatsapp_link}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Contacter sur WhatsApp
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Création Profil / CV */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Ajouter un Entrepreneur, Freelance ou CV"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <Label required>Membre concerné</Label>
            <select
              required
              value={form.member}
              onChange={(e) => setForm({ ...form, member: e.target.value })}
              className="w-full h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
            >
              <option value="">-- Sélectionner un membre --</option>
              {members.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.first_name} {m.last_name} ({m.phone})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label required>Type de profil</Label>
              <select
                value={form.profile_type}
                onChange={(e) =>
                  setForm({ ...form, profile_type: e.target.value as NetworkProfileType })
                }
                className="w-full h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
              >
                {PROFILE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <Label required>Domaine métier</Label>
              <select
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value as BusinessDomain })}
                className="w-full h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
              >
                {DOMAINS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
          </div>

          {form.profile_type !== "JOB_SEEKER" && (
            <div>
              <Label required>Statut de l&apos;activité</Label>
              <select
                value={form.legal_status}
                onChange={(e) => setForm({ ...form, legal_status: e.target.value as LegalStatus })}
                className="w-full h-10 px-3 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
              >
                {LEGAL_STATUSES.filter((s) => s.value !== "NOT_APPLICABLE").map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <Label required>
              {form.profile_type === "JOB_SEEKER"
                ? "Titre du poste recherché / Intitulé CV"
                : "Nom de l'entreprise ou de l'activité"}
            </Label>
            <Input
              required
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              placeholder={
                form.profile_type === "JOB_SEEKER"
                  ? "Ex: Comptable OHADA / Développeur Web / Assistant Administratif"
                  : "Ex: Cabinet BTP Betsaleel / Électricité Générale Pro"
              }
            />
          </div>

          <div>
            <Label required>Description & Services / Parcours</Label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full p-2.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Compétences clés</Label>
              <Input
                value={form.skills_summary}
                onChange={(e) => setForm({ ...form, skills_summary: e.target.value })}
                placeholder="Ex: Excel, OHADA, Plomberie, React…"
              />
            </div>
            <div>
              <Label required>Numéro WhatsApp</Label>
              <Input
                required
                value={form.whatsapp_number}
                onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
                placeholder="+24206..."
              />
            </div>
          </div>

          <div>
            <Label>Lien vers le CV ou Portfolio (optionnel)</Label>
            <Input
              type="url"
              value={form.cv_url}
              onChange={(e) => setForm({ ...form, cv_url: e.target.value })}
              placeholder="https://..."
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="default" isLoading={isSubmitting}>
              Publier dans le Réseau
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

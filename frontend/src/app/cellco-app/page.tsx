"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  mobileService,
  BrigadeMobileOverview,
} from "@/services/mobile.service";
import {
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Users,
  Calendar,
  CloudOff,
  RefreshCw,
  Mic,
  Square,
  Send,
  Phone,
  MessageSquareText,
  UserPlus,
  GitMerge,
} from "lucide-react";

const OFFLINE_QUEUE_KEY = "hsc-cellco-offline-attendance";

interface QueuedBatch {
  date: string;
  event_type: string;
  records: { member_id: number; is_present: boolean }[];
  queued_at: string;
}

const STAGE_BADGES: Record<string, string> = {
  ACCUEIL: "1. Accueil",
  MODULE_1: "2. Module 1",
  MODULE_2: "3. Module 2",
  BAPTEME: "4. Baptême",
  INTEGRE: "5. Intégré",
};

export default function CellcoAppPage() {
  const today = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState<"attendance" | "register" | "alerts">("attendance");
  const [selectedDate, setSelectedDate] = useState(today);
  const [eventType, setEventType] = useState("Culte Dominical");
  const [selectedCellcoId, setSelectedCellcoId] = useState<string>("");

  const [overview, setOverview] = useState<BrigadeMobileOverview | null>(null);
  const [attendanceDraft, setAttendanceDraft] = useState<Record<number, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "warn" | "err"; text: string } | null>(null);
  const [offlineCount, setOfflineCount] = useState(0);

  // Formulaire Enregistrement Membre + Parcours Assimilation (signalement auto Accueil)
  const [newMember, setNewMember] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    address: "",
    status: "NOUVEAU" as "NOUVEAU" | "ACTIF",
    is_baptized: false,
    assimilation_stage: "CONTACT" as "CONTACT" | "M1" | "M2" | "BAPTISM" | "INTEGRATED",
  });
  const [isCreatingMember, setIsCreatingMember] = useState(false);

  // Formulaire alerte rapide (Écrit OU Vocal)
  const [alertMemberId, setAlertMemberId] = useState<string>("");
  const [alertCategory, setAlertCategory] = useState("Urgence Santé / Hospitalisation");
  const [alertMode, setAlertMode] = useState<"text" | "voice">("text");
  const [alertNotes, setAlertNotes] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [isSendingAlert, setIsSendingAlert] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const refreshOfflineCount = () => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      const list: QueuedBatch[] = raw ? JSON.parse(raw) : [];
      setOfflineCount(list.length);
    } catch {
      setOfflineCount(0);
    }
  };

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await mobileService.getBrigadeOverview({
        date: selectedDate,
        event_type: eventType,
        brigade_id: selectedCellcoId || undefined,
      });
      setOverview(data);
      const initialDraft: Record<number, boolean> = {};
      for (const m of data.members || []) {
        if (m.attendance_status !== null && m.attendance_status !== undefined) {
          initialDraft[m.id] = m.attendance_status;
        }
      }
      setAttendanceDraft(initialDraft);
      if (!alertMemberId && data.members?.length) {
        setAlertMemberId(String(data.members[0].id));
      }
    } catch (err) {
      console.error("Erreur chargement App Cellco / GDC:", err);
      setFeedback({
        type: "err",
        text: "Impossible de charger votre Cellco / GDC (vérifiez la connexion au serveur).",
      });
    } finally {
      setIsLoading(false);
    }
  }, [selectedDate, eventType, selectedCellcoId]);

  useEffect(() => {
    loadOverview();
    refreshOfflineCount();
  }, [loadOverview]);

  const startVoiceRecording = async () => {
    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setVoiceUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setFeedback({
        type: "warn",
        text: "Micro non accessible sur ce navigateur. Utilisez la saisie écrite.",
      });
      setAlertMode("text");
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const toggleMember = (memberId: number, value: boolean) => {
    setAttendanceDraft((prev) => ({ ...prev, [memberId]: value }));
  };

  const markAllPresent = () => {
    if (!overview?.members) return;
    const next: Record<number, boolean> = {};
    for (const m of overview.members) {
      next[m.id] = true;
    }
    setAttendanceDraft(next);
  };

  const handleSaveAttendance = async () => {
    const records = Object.entries(attendanceDraft).map(([id, is_present]) => ({
      member_id: Number(id),
      is_present,
    }));
    if (records.length === 0) {
      setFeedback({ type: "warn", text: "Pointez au moins un fidèle avant d'enregistrer." });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    const payload = { date: selectedDate, event_type: eventType, records };

    try {
      const res = await mobileService.submitBulkAttendance(payload);
      setFeedback({
        type: "ok",
        text: `Pointage Cellco / GDC enregistré (${res.created} créé(s), ${res.updated} mis à jour).`,
      });
      await loadOverview();
    } catch {
      if (typeof window !== "undefined") {
        const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
        const list: QueuedBatch[] = raw ? JSON.parse(raw) : [];
        list.push({ ...payload, queued_at: new Date().toISOString() });
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
        refreshOfflineCount();
      }
      setFeedback({
        type: "warn",
        text: "Hors-ligne : pointage sauvegardé sur le téléphone. Synchronisez dès que le réseau revient.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const syncOfflineQueue = async () => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const list: QueuedBatch[] = raw ? JSON.parse(raw) : [];
    if (!list.length) return;

    setIsSaving(true);
    const remaining: QueuedBatch[] = [];
    let synced = 0;

    for (const batch of list) {
      try {
        await mobileService.submitBulkAttendance({
          date: batch.date,
          event_type: batch.event_type,
          records: batch.records,
        });
        synced += 1;
      } catch {
        remaining.push(batch);
      }
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    refreshOfflineCount();
    setIsSaving(false);
    setFeedback({
      type: remaining.length === 0 ? "ok" : "warn",
      text: `${synced} lot(s) synchronisé(s). ${remaining.length} encore en attente.`,
    });
    if (synced > 0) await loadOverview();
  };

  const handleRegisterMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMember.first_name.trim() || !newMember.last_name.trim()) return;
    setIsCreatingMember(true);
    setFeedback(null);
    try {
      const res = await mobileService.createCellcoMember({
        ...newMember,
        brigade_id: selectedCellcoId ? Number(selectedCellcoId) : undefined,
      });
      setNewMember({
        first_name: "",
        last_name: "",
        phone: "",
        address: "",
        status: "NOUVEAU",
        is_baptized: false,
        assimilation_stage: "CONTACT",
      });
      setFeedback({
        type: "ok",
        text: res.accueil_notified
          ? `${res.first_name} ${res.last_name} enregistré(e) dans la Cellco / GDC. Le service d'Accueil a été automatiquement signalé pour le suivi des modules.`
          : `${res.first_name} ${res.last_name} enregistré(e) dans la Cellco / GDC.`,
      });
      await loadOverview();
      setActiveTab("attendance");
    } catch {
      setFeedback({
        type: "err",
        text: "Impossible d'enregistrer ce membre dans la Cellco / GDC.",
      });
    } finally {
      setIsCreatingMember(false);
    }
  };

  const handleSendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertMemberId) return;
    setIsSendingAlert(true);
    setFeedback(null);
    try {
      await mobileService.createBrigadeAlert({
        member_id: Number(alertMemberId),
        title: alertCategory,
        description: alertNotes.trim() || alertCategory,
        has_voice_note: Boolean(voiceUrl),
      });
      setAlertNotes("");
      setVoiceUrl(null);
      setFeedback({
        type: "ok",
        text: "Urgence transmise directement à la Direction d'Église de votre extension et à ses délégués.",
      });
      await loadOverview();
    } catch {
      setFeedback({
        type: "err",
        text: "Impossible d'envoyer l'alerte pastorale.",
      });
    } finally {
      setIsSendingAlert(false);
    }
  };

  const members = overview?.members || [];
  const presentCount = Object.values(attendanceDraft).filter(Boolean).length;
  const absentCount = Object.values(attendanceDraft).filter((v) => v === false).length;

  return (
    <div className="space-y-4">
      {offlineCount > 0 && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>{offlineCount} pointage(s) en attente de synchronisation</span>
          </div>
          <button
            type="button"
            onClick={syncOfflineQueue}
            disabled={isSaving}
            className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl p-3 text-xs font-medium border ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300"
              : feedback.type === "warn"
              ? "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300"
              : "bg-red-50 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Sélecteur Cellco / GDC & Date */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-3.5 space-y-3 shadow-xs">
        {overview?.brigades && overview.brigades.length > 1 && (
          <select
            value={selectedCellcoId}
            onChange={(e) => setSelectedCellcoId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl text-xs font-medium border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
          >
            <option value="">Toutes mes Cellco / GDC ({overview.brigades.length})</option>
            {overview.brigades.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name} {b.neighborhood ? `· ${b.neighborhood}` : ""}
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full h-10 pl-8 pr-2 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            />
          </div>
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
          >
            <option value="Culte Dominical">Culte Dominical</option>
            <option value="Culte en Semaine">Culte en Semaine</option>
            <option value="Réunion Cellco / GDC">Réunion Cellco / GDC</option>
            <option value="Veillée / Programme Spécial">Veillée / Spécial</option>
          </select>
        </div>
      </div>

      {/* Onglet 1 : Pointage & Parcours Membres */}
      {activeTab === "attendance" && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase font-semibold">Effectif</p>
              <p className="text-lg font-bold">{members.length}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 text-center">
              <p className="text-[10px] text-emerald-700 dark:text-emerald-300 uppercase font-semibold">Présents</p>
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{presentCount}</p>
            </div>
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3 text-center">
              <p className="text-[10px] text-rose-700 dark:text-rose-300 uppercase font-semibold">Absents</p>
              <p className="text-lg font-bold text-rose-700 dark:text-rose-300">{absentCount}</p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Membres & Parcours Cellco / GDC
            </h2>
            {members.length > 0 && (
              <button
                type="button"
                onClick={markAllPresent}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400"
              >
                Tout marquer présent
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="py-10 text-center text-xs text-gray-400">
              Chargement des membres de la Cellco / GDC…
            </div>
          ) : members.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-6 text-center text-xs text-gray-500">
              {overview?.detail || "Aucun membre trouvé dans cette Cellco / GDC."}
            </div>
          ) : (
            <div className="space-y-2">
              {members.map((m) => {
                const statusVal = attendanceDraft[m.id];
                return (
                  <div
                    key={m.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {m.first_name} {m.last_name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400 mt-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                            <GitMerge className="w-2.5 h-2.5" />
                            {STAGE_BADGES[m.assimilation_stage || "ACCUEIL"] || "1. Accueil"}
                          </span>
                          {m.phone && (
                            <a
                              href={`tel:${m.phone}`}
                              className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400"
                            >
                              <Phone className="w-3 h-3" />
                              {m.phone}
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleMember(m.id, true)}
                          className={`px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all ${
                            statusVal === true
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300"
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Présent
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMember(m.id, false)}
                          className={`px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all ${
                            statusVal === false
                              ? "bg-rose-600 text-white shadow-sm"
                              : "bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300"
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Absent
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleSaveAttendance}
                disabled={isSaving}
                className="w-full py-3.5 rounded-2xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-bold text-sm shadow-md transition-colors"
              >
                {isSaving ? "Enregistrement en cours…" : "Valider le pointage Cellco / GDC"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Onglet 2 : Enregistrer un membre Cellco / GDC + Parcours d'Assimilation */}
      {activeTab === "register" && (
        <form
          onSubmit={handleRegisterMember}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-3"
        >
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2 text-blue-700 dark:text-blue-400">
              <UserPlus className="w-4 h-4" />
              Enregistrer un membre dans la Cellco / GDC
            </h2>
            <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
              Renseignez son parcours (nouveau venu, baptême, modules déjà suivis) : le service d&apos;Accueil sera automatiquement signalé pour la suite de son assimilation.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={newMember.first_name}
              onChange={(e) => setNewMember({ ...newMember, first_name: e.target.value })}
              placeholder="Prénom *"
              className="h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              value={newMember.last_name}
              onChange={(e) => setNewMember({ ...newMember, last_name: e.target.value })}
              placeholder="Nom *"
              className="h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              value={newMember.phone}
              onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
              placeholder="Téléphone / WhatsApp"
              className="h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            />
            <input
              type="text"
              value={newMember.address}
              onChange={(e) => setNewMember({ ...newMember, address: e.target.value })}
              placeholder="Quartier"
              className="h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={newMember.status}
              onChange={(e) => setNewMember({ ...newMember, status: e.target.value as "NOUVEAU" | "ACTIF" })}
              className="h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            >
              <option value="NOUVEAU">Nouveau venu</option>
              <option value="ACTIF">Membre déjà actif</option>
            </select>

            <label className="h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newMember.is_baptized}
                onChange={(e) => setNewMember({ ...newMember, is_baptized: e.target.checked })}
                className="w-4 h-4 rounded text-blue-600"
              />
              <span>Déjà baptisé ?</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">
              Où en est-il dans le parcours de l&apos;église ?
            </label>
            <select
              value={newMember.assimilation_stage}
              onChange={(e) =>
                setNewMember({
                  ...newMember,
                  assimilation_stage: e.target.value as typeof newMember.assimilation_stage,
                })
              }
              className="w-full h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            >
              <option value="CONTACT">1. Accueil (Aucun module fait — à suivre)</option>
              <option value="M1">2. Module 1 (Affermissement en cours / fait)</option>
              <option value="M2">3. Module 2 (Doctrine en cours / fait)</option>
              <option value="BAPTISM">4. Préparation au Baptême</option>
              <option value="INTEGRATED">5. Parcours complet & Intégré</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={isCreatingMember}
            className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            {isCreatingMember ? "Enregistrement…" : "Enregistrer & Signaler au Suivi Accueil"}
          </button>
        </form>
      )}

      {/* Onglet 3 : Urgences (Écrit OU Vocal -> Direction d'Église locale) */}
      {activeTab === "alerts" && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendAlert}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-3"
          >
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <ShieldAlert className="w-4 h-4" />
                Signaler une urgence à la Direction d&apos;Église
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Transmis uniquement à la Direction d&apos;Église de votre extension et à ses délégués.
              </p>
            </div>

            <select
              required
              value={alertMemberId}
              onChange={(e) => setAlertMemberId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            >
              <option value="">-- Sélectionner un membre de la Cellco / GDC --</option>
              {members.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.first_name} {m.last_name}
                </option>
              ))}
            </select>

            <select
              value={alertCategory}
              onChange={(e) => setAlertCategory(e.target.value)}
              className="w-full h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            >
              <option value="Urgence Santé / Hospitalisation">Urgence Santé / Hospitalisation</option>
              <option value="Deuil Familial">Deuil Familial</option>
              <option value="Aide Matérielle / Sociale">Aide Matérielle / Sociale</option>
              <option value="Décrochage (3 dimanches d'absence)">Décrochage (3 dimanches d&apos;absence)</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAlertMode("text")}
                className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                  alertMode === "text"
                    ? "bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                    : "border-gray-200 dark:border-slate-700 text-gray-500"
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Par écrit
              </button>
              <button
                type="button"
                onClick={() => setAlertMode("voice")}
                className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                  alertMode === "voice"
                    ? "bg-indigo-50 border-indigo-500 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-gray-200 dark:border-slate-700 text-gray-500"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                Par vocal
              </button>
            </div>

            {alertMode === "voice" && (
              <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                    {isRecording ? "Enregistrement vocal en cours…" : voiceUrl ? "Mémo vocal prêt" : "Enregistrer un mémo vocal"}
                  </span>
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={startVoiceRecording}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      Démarrer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopVoiceRecording}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Stop
                    </button>
                  )}
                </div>
                {voiceUrl && <audio controls src={voiceUrl} className="w-full h-8" />}
              </div>
            )}

            <textarea
              rows={3}
              value={alertNotes}
              onChange={(e) => setAlertNotes(e.target.value)}
              placeholder="Précisions écrites (hôpital, quartier, besoin, résumé du vocal)…"
              className="w-full p-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            />

            <button
              type="submit"
              disabled={isSendingAlert || !alertMemberId}
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              {isSendingAlert ? "Envoi en cours…" : "Transmettre à la Direction d'Église"}
            </button>
          </form>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Alertes actives de ma Cellco / GDC ({overview?.alerts?.length || 0})
            </h3>
            {!overview?.alerts?.length ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-5 text-center text-xs text-gray-400">
                Aucune alerte ouverte pour le moment.
              </div>
            ) : (
              overview.alerts.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-rose-200/70 dark:border-rose-500/20 p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-rose-700 dark:text-rose-400">
                      {a.title}
                    </p>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold">
                      {a.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold">{a.member_name}</p>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    {a.description}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Barre de navigation basse PWA Cellco / GDC (3 onglets) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-gray-200 dark:border-slate-800">
        <div className="max-w-lg mx-auto grid grid-cols-3 py-2 px-3 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("attendance")}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
              activeTab === "attendance"
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400"
                : "text-gray-500 dark:text-slate-400"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Pointage</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("register")}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
              activeTab === "register"
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400"
                : "text-gray-500 dark:text-slate-400"
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Membre</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("alerts")}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
              activeTab === "alerts"
                ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400"
                : "text-gray-500 dark:text-slate-400"
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Urgences ({overview?.alerts?.length || 0})</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

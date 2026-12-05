"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  mobileService,
  MemberSelfProfile,
  MemberDirectoryItem,
} from "@/services/mobile.service";
import {
  BellRing,
  IdCard,
  Briefcase,
  HeartHandshake,
  MessagesSquare,
  CheckCircle2,
  QrCode,
  Search,
  MessageCircle,
  Send,
  Building2,
  Users,
  Mic,
  Square,
  MessageSquareText,
  Lock,
  Sparkles,
} from "lucide-react";

const ASSIMILATION_STEPS = [
  { code: "CONTACT", label: "1. Accueil (1ère visite)" },
  { code: "M1", label: "2. Module 1 — Affermissement" },
  { code: "M2", label: "3. Module 2 — Doctrine" },
  { code: "BAPTISM", label: "4. Préparation au Baptême" },
  { code: "INTEGRATED", label: "5. Intégré dans un Département" },
];

const UPCOMING_NETWORKS = [
  {
    name: "Réseau des Entrepreneurs HSC",
    desc: "Partage d'opportunités, entraide professionnelle et recommandations entre membres.",
    tag: "Business & Métiers",
  },
  {
    name: "Groupes de Prière & Intercession",
    desc: "Sujets de prière partagés, chaînes de prière et encouragements quotidiens.",
    tag: "Vie Spirituelle",
  },
  {
    name: "Jeunesse, Couples & Familles",
    desc: "Échanges thématiques, sorties communautaires et entraide fraternelle.",
    tag: "Communauté",
  },
];

export default function MemberAppPage() {
  const [tab, setTab] = useState<"feed" | "card" | "directory" | "contact" | "networks">("feed");
  const [profile, setProfile] = useState<MemberSelfProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Réseau d'Affaires, Entrepreneurs & Base CV Mondiale
  const [dirItems, setDirItems] = useState<MemberDirectoryItem[]>([]);
  const [dirQuery, setDirQuery] = useState("");
  const [dirProfileType, setDirProfileType] = useState("ALL");
  const [dirDomain, setDirDomain] = useState("ALL");
  const [dirLegalStatus, setDirLegalStatus] = useState("ALL");
  const [dirLoading, setDirLoading] = useState(false);

  // Contacter Cellco ou Secrétariat (Écrit OU Vocal)
  const [recipient, setRecipient] = useState<"CELLCO" | "SECRETARIAT">("CELLCO");
  const [inputMode, setInputMode] = useState<"text" | "voice">("text");
  const [reqTitle, setReqTitle] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [reqSending, setReqSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err" | "warn"; text: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await mobileService.getMemberMe();
      setProfile(data);
    } catch (err) {
      console.error("Erreur profil membre:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadDirectory = useCallback(async () => {
    setDirLoading(true);
    try {
      const res = await mobileService.getMemberDirectory({
        profile_type: dirProfileType,
        domain: dirDomain,
        legal_status: dirLegalStatus,
        q: dirQuery.trim() || undefined,
      });
      setDirItems(res.results || []);
    } catch (err) {
      console.error("Erreur réseau d'affaires:", err);
    } finally {
      setDirLoading(false);
    }
  }, [dirProfileType, dirDomain, dirLegalStatus, dirQuery]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (tab === "directory") {
      loadDirectory();
    }
  }, [tab, loadDirectory]);

  const startRecording = async () => {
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
      setInputMode("text");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    setReqSending(true);
    setFeedback(null);
    try {
      const res = await mobileService.sendSupportRequest({
        title: reqTitle.trim(),
        description: reqDesc.trim() || reqTitle.trim(),
        recipient,
        has_voice_note: Boolean(voiceUrl),
      });
      setReqTitle("");
      setReqDesc("");
      setVoiceUrl(null);
      setFeedback({ type: "ok", text: res.detail || "Message transmis avec succès." });
    } catch {
      setFeedback({
        type: "err",
        text: "Impossible d'envoyer votre message. Vérifiez que votre fiche membre est bien liée.",
      });
    } finally {
      setReqSending(false);
    }
  };

  const member = profile?.member;
  const announcements = profile?.announcements || [];
  const currentStageIndex = ASSIMILATION_STEPS.findIndex(
    (s) => s.code === profile?.assimilation?.stage_code
  );

  return (
    <div className="space-y-4">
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

      {/* Onglet 1 : Fil de l'Église (Programmes, Messages & Newsletters) */}
      {tab === "feed" && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-r from-blue-950 to-indigo-900 text-white p-4 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
              {member?.campus_name || profile?.user?.campus_name || "Église Hauts Standards pour Christ"}
            </p>
            <h1 className="text-base font-bold">
              Programmes, Messages & Actualités
            </h1>
            <p className="text-xs text-blue-100/80">
              Restez informé de la vie de votre église, des cultes et des annonces officielles.
            </p>
          </div>

          {/* Programme hebdomadaire type */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Rendez-vous de la semaine
            </h2>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-500/10 flex items-center justify-between">
                <span className="font-semibold">Culte Dominical</span>
                <span className="text-blue-700 dark:text-blue-300 font-medium">Dimanche · 08h30</span>
              </div>
              <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-slate-800/70 flex items-center justify-between">
                <span className="font-semibold">Réunion Cellco (Cellule Connectée)</span>
                <span className="text-gray-500 dark:text-slate-300">Selon votre Cellco</span>
              </div>
            </div>
          </div>

          {/* Messages & Newsletters envoyés par le campus */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Messages & Newsletters de l&apos;Église ({announcements.length})
            </h2>
            {isLoading ? (
              <div className="py-8 text-center text-xs text-gray-400">
                Chargement des messages de l&apos;église…
              </div>
            ) : announcements.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-5 text-center text-xs text-gray-400">
                Aucune annonce publiée pour le moment par votre campus.
              </div>
            ) : (
              announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{a.title}</p>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold">
                      {a.channel}
                    </span>
                  </div>
                  {a.body && (
                    <p className="text-xs text-gray-600 dark:text-slate-300 whitespace-pre-line">
                      {a.body}
                    </p>
                  )}
                  <p className="text-[10px] text-gray-400">
                    {new Date(a.created_at).toLocaleDateString("fr-FR")}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Onglet 2 : Ma Carte Membre & Parcours d'Assimilation */}
      {tab === "card" && (
        <div className="space-y-4">
          {!profile?.linked || !member ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-5 text-center space-y-2">
              <p className="text-sm font-bold">Fiche membre non encore rattachée</p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {profile?.detail ||
                  "Contactez le secrétariat de votre campus pour relier votre compte à votre fiche fidèle."}
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-3xl bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 text-white p-5 shadow-lg space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-sky-300 font-semibold">
                      Carte Fidèle · Hauts Standards pour Christ
                    </p>
                    <h2 className="text-xl font-bold mt-1">
                      {member.first_name} {member.last_name}
                    </h2>
                    <p className="text-xs text-blue-200 mt-0.5">
                      {member.campus_name || "Église HSC"}
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center">
                    <QrCode className="w-6 h-6 text-sky-300" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span className="truncate">
                      {member.brigade_name || "Cellco non assignée"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span className="truncate">
                      {member.department_name || "Aucun département"}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-black/25 px-3 py-2 flex items-center justify-between text-[11px] font-mono">
                  <span className="text-blue-200">ID QR</span>
                  <span className="truncate ml-2">{member.qr_code.slice(0, 18)}…</span>
                </div>
              </div>

              {/* Parcours d'assimilation */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Mon Parcours d&apos;Assimilation
                  </h3>
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                    {profile.assimilation?.progress || "1/5"}
                  </span>
                </div>
                <div className="space-y-2">
                  {ASSIMILATION_STEPS.map((step, idx) => {
                    const isDone = currentStageIndex >= idx && currentStageIndex !== -1;
                    const isCurrent = currentStageIndex === idx;
                    return (
                      <div
                        key={step.code}
                        className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                          isCurrent
                            ? "border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 text-blue-900 dark:text-blue-200 font-bold"
                            : isDone
                            ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/20 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                            : "border-gray-200 dark:border-slate-800 text-gray-400"
                        }`}
                      >
                        <span>{step.label}</span>
                        {isDone && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Onglet 3 : Réseau d'Affaires, Entrepreneurs & Base CV Mondiale HSC */}
      {tab === "directory" && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-3 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dirQuery}
                onChange={(e) => setDirQuery(e.target.value)}
                placeholder="Rechercher un CV, métier, compétence ou entreprise…"
                className="w-full h-10 pl-9 pr-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={dirProfileType}
                onChange={(e) => setDirProfileType(e.target.value)}
                className="h-9 px-2.5 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
              >
                <option value="ALL">Tous profils</option>
                <option value="ENTREPRENEUR">Entrepreneurs</option>
                <option value="JOB_SEEKER">Chercheurs d&apos;emploi (CV)</option>
                <option value="FREELANCE">Freelances</option>
              </select>
              <select
                value={dirDomain}
                onChange={(e) => setDirDomain(e.target.value)}
                className="h-9 px-2.5 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
              >
                <option value="ALL">Tous domaines</option>
                <option value="ADMIN">Administratif &amp; Gestion</option>
                <option value="DIGITAL">Numérique &amp; Tech</option>
                <option value="INDUSTRY">Industrie &amp; BTP</option>
                <option value="COMMERCE">Commerce</option>
                <option value="FINANCE">Finances &amp; Droit</option>
                <option value="HEALTH">Santé &amp; Social</option>
                <option value="EDUCATION">Éducation</option>
                <option value="AGRO">Agriculture &amp; Élevage</option>
                <option value="ART_MEDIA">Arts &amp; Médias</option>
              </select>
            </div>
            <select
              value={dirLegalStatus}
              onChange={(e) => setDirLegalStatus(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
            >
              <option value="ALL">Tous statuts (Formel / Informel / Freelance)</option>
              <option value="FORMAL">Entreprise formelle (immatriculée)</option>
              <option value="INFORMAL">Activité informelle / En structuration</option>
              <option value="FREELANCE">Freelance / Indépendant</option>
              <option value="NOT_APPLICABLE">Profil CV / Emploi</option>
            </select>
          </div>

          {dirLoading ? (
            <div className="py-8 text-center text-xs text-gray-400">
              Chargement du Réseau d&apos;Affaires HSC…
            </div>
          ) : dirItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-6 text-center text-xs text-gray-400">
              Aucun profil ou CV trouvé pour ces critères.
            </div>
          ) : (
            <div className="space-y-2.5">
              {dirItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{item.business_name}</p>
                      <p className="text-[11px] text-gray-500">
                        {item.owner_name} · {item.domain_display || item.category_display}
                      </p>
                    </div>
                    {item.campus_name && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold">
                        {item.campus_name}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold">
                      {item.profile_type_display}
                    </span>
                    {item.legal_status_display && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 font-medium">
                        {item.legal_status_display}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 dark:text-slate-300">
                    {item.description}
                  </p>
                  {item.skills_summary && (
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">
                      <strong>Compétences :</strong> {item.skills_summary}
                    </p>
                  )}
                  <div className="flex gap-2">
                    {item.cv_url && (
                      <a
                        href={item.cv_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-xs font-bold"
                      >
                        Voir CV
                      </a>
                    )}
                    <a
                      href={item.whatsapp_link}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Contacter sur WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Onglet 4 : Contacter ma Cellco ou le Secrétariat (Écrit OU Vocal) */}
      {tab === "contact" && (
        <form
          onSubmit={handleSupportSubmit}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 space-y-3"
        >
          <div>
            <h2 className="text-sm font-bold">Écrire à ma Cellco ou au Secrétariat</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Pour une demande de prière, une urgence ou une question, adressez-vous à votre Cellco (Cellule Connectée) ou directement au secrétariat de votre église.
            </p>
          </div>

          {/* Choix du destinataire */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRecipient("CELLCO")}
              className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                recipient === "CELLCO"
                  ? "border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 text-blue-900 dark:text-blue-200 font-bold"
                  : "border-gray-200 dark:border-slate-700 text-gray-500"
              }`}
            >
              <p>Ma Cellco</p>
              <p className="text-[10px] font-normal opacity-80 truncate">
                {member?.brigade_name || "Cellule Connectée"}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setRecipient("SECRETARIAT")}
              className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                recipient === "SECRETARIAT"
                  ? "border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 text-blue-900 dark:text-blue-200 font-bold"
                  : "border-gray-200 dark:border-slate-700 text-gray-500"
              }`}
            >
              <p>Secrétariat Église</p>
              <p className="text-[10px] font-normal opacity-80 truncate">
                {member?.campus_name || "Mon campus"}
              </p>
            </button>
          </div>

          {/* Choix Écrit OU Vocal */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setInputMode("text")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                inputMode === "text"
                  ? "bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                  : "border-gray-200 dark:border-slate-700 text-gray-500"
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Message écrit
            </button>
            <button
              type="button"
              onClick={() => setInputMode("voice")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                inputMode === "voice"
                  ? "bg-indigo-50 border-indigo-500 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "border-gray-200 dark:border-slate-700 text-gray-500"
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              Message vocal
            </button>
          </div>

          {inputMode === "voice" && (
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                  {isRecording ? "Enregistrement en cours…" : voiceUrl ? "Vocal prêt" : "Enregistrer un vocal"}
                </span>
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Parler
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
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

          <input
            type="text"
            required
            value={reqTitle}
            onChange={(e) => setReqTitle(e.target.value)}
            placeholder="Objet (ex: Sujet de prière, Urgence, Visite…)"
            className="w-full h-10 px-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
          />

          <textarea
            rows={3}
            value={reqDesc}
            onChange={(e) => setReqDesc(e.target.value)}
            placeholder="Votre message…"
            className="w-full p-3 rounded-xl text-xs border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
          />

          <button
            type="submit"
            disabled={reqSending || !reqTitle.trim()}
            className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            {reqSending
              ? "Envoi…"
              : recipient === "CELLCO"
              ? "Envoyer à ma Cellco"
              : "Envoyer au Secrétariat"}
          </button>
        </form>
      )}

      {/* Onglet 5 : Petits Réseaux de l'Église (Aperçu visuel non fonctionnel — en réflexion) */}
      {tab === "networks" && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
              <p className="font-bold">Espace Réseaux & Groupes — Aperçu (Bientôt disponible)</p>
              <p className="text-[11px] opacity-85">
                Cette section présente les futurs espaces communautaires interactifs de l&apos;église (en cours de réflexion avant activation).
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {UPCOMING_NETWORKS.map((net) => (
              <div
                key={net.name}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 p-4 opacity-85 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      {net.tag}
                    </span>
                    <h3 className="text-sm font-bold mt-0.5">{net.name}</h3>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-500 text-[10px] font-semibold">
                    <Lock className="w-3 h-3" />
                    Bientôt
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-slate-400">{net.desc}</p>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled
            className="w-full py-3 rounded-xl border border-dashed border-gray-300 dark:border-slate-700 text-gray-400 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed"
          >
            <Lock className="w-3.5 h-3.5" />
            Créer un groupe de prière ou d&apos;entraide (Bientôt disponible)
          </button>
        </div>
      )}

      {/* Barre de navigation basse PWA Membre (5 onglets) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-gray-200 dark:border-slate-800">
        <div className="max-w-lg mx-auto grid grid-cols-5 py-2 px-1 gap-0.5">
          {[
            { id: "feed", label: "Actus", icon: <BellRing className="w-4 h-4" /> },
            { id: "card", label: "Carte", icon: <IdCard className="w-4 h-4" /> },
            { id: "directory", label: "Annuaire", icon: <Briefcase className="w-4 h-4" /> },
            { id: "contact", label: "Contacter", icon: <HeartHandshake className="w-4 h-4" /> },
            { id: "networks", label: "Réseaux", icon: <MessagesSquare className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
                tab === item.id
                  ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400"
                  : "text-gray-500 dark:text-slate-400"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

import { apiClient } from "@/lib/apiClient";

export interface BrigadeMobileMember {
  id: number;
  first_name: string;
  last_name: string;
  phone: string;
  status: string;
  brigade?: number | null;
  brigade_name?: string | null;
  assimilation_stage?: string;
  assimilation_progress?: string;
  is_baptized?: boolean;
  attendance_status: boolean | null;
}

export interface BrigadeMobileOverview {
  date: string;
  event_type: string;
  brigades: {
    id: number;
    name: string;
    neighborhood?: string;
    leader_name?: string;
    members_count?: number;
  }[];
  members: BrigadeMobileMember[];
  alerts: {
    id: number;
    member: number;
    member_name?: string;
    title: string;
    description: string;
    status: string;
    created_at: string;
  }[];
  detail?: string;
}

export interface MemberAnnouncement {
  id: number;
  title: string;
  channel: string;
  body: string;
  status: string;
  created_at: string;
}

export interface MemberSelfProfile {
  linked: boolean;
  detail?: string;
  user?: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    campus_name?: string | null;
  };
  member?: {
    id: number;
    first_name: string;
    last_name: string;
    phone: string;
    email?: string | null;
    address: string;
    status: string;
    ecclesial_function: string;
    sms_opt_in: boolean;
    whatsapp_opt_in: boolean;
    qr_code: string;
    campus_name?: string | null;
    brigade_name?: string | null;
    brigade_leader?: string | null;
    department_name?: string | null;
  };
  assimilation?: {
    stage_code: string;
    stage_label: string;
    progress: string;
    started_at: string;
    baptism_interview?: {
      status: string;
      interview_date: string;
      scheduled_baptism_date?: string | null;
    } | null;
  };
  recent_attendances?: {
    id: number;
    date: string;
    event_type: string;
    is_present: boolean;
  }[];
  announcements?: MemberAnnouncement[];
}

export interface MemberDirectoryItem {
  id: number;
  business_name: string;
  profile_type: "ENTREPRENEUR" | "JOB_SEEKER" | "FREELANCE";
  profile_type_display: string;
  domain: string;
  domain_display: string;
  legal_status: string;
  legal_status_display: string;
  category: string;
  category_display: string;
  description: string;
  skills_summary?: string;
  experience_years?: number;
  cv_url?: string | null;
  whatsapp_number: string;
  whatsapp_link: string;
  owner_name: string;
  campus_name?: string | null;
}

export const mobileService = {
  // ── App Mobile Cellco / GDC ──────────────────────────────────────────────
  async getBrigadeOverview(params?: {
    date?: string;
    event_type?: string;
    brigade_id?: number | string;
  }): Promise<BrigadeMobileOverview> {
    const response = await apiClient.get<BrigadeMobileOverview>(
      "/mobile/brigade/overview/",
      { params }
    );
    return response.data;
  },

  async submitBulkAttendance(payload: {
    date: string;
    event_type: string;
    records: { member_id: number; is_present: boolean }[];
  }): Promise<{
    date: string;
    event_type: string;
    created: number;
    updated: number;
    skipped_member_ids: number[];
  }> {
    const response = await apiClient.post(
      "/mobile/brigade/bulk-attendance/",
      payload
    );
    return response.data;
  },

  async createBrigadeAlert(payload: {
    member_id: number;
    title: string;
    description?: string;
    has_voice_note?: boolean;
  }) {
    const response = await apiClient.post("/mobile/brigade/alerts/", payload);
    return response.data;
  },

  async createCellcoMember(payload: {
    first_name: string;
    last_name: string;
    phone?: string;
    address?: string;
    brigade_id?: number;
    status?: "NOUVEAU" | "ACTIF";
    is_baptized?: boolean;
    assimilation_stage?: "CONTACT" | "M1" | "M2" | "BAPTISM" | "INTEGRATED";
  }) {
    const response = await apiClient.post("/mobile/brigade/members/", payload);
    return response.data;
  },

  async delegateMembersToCellco(payload: {
    member_ids: (number | string)[];
    brigade_id: number | null;
  }) {
    const response = await apiClient.post("/members/list/assign-cellco/", payload);
    return response.data;
  },

  // ── App Mobile Membre ────────────────────────────────────────────────────
  async getMemberMe(): Promise<MemberSelfProfile> {
    const response = await apiClient.get<MemberSelfProfile>("/mobile/member/me/");
    return response.data;
  },

  async updateMemberMe(payload: {
    phone?: string;
    email?: string;
    address?: string;
    sms_opt_in?: boolean;
    whatsapp_opt_in?: boolean;
  }): Promise<MemberSelfProfile> {
    const response = await apiClient.patch<MemberSelfProfile>(
      "/mobile/member/me/",
      payload
    );
    return response.data;
  },

  async getMemberDirectory(params?: {
    profile_type?: string;
    domain?: string;
    legal_status?: string;
    category?: string;
    q?: string;
  }): Promise<{ count: number; results: MemberDirectoryItem[] }> {
    const response = await apiClient.get("/mobile/member/directory/", { params });
    return response.data;
  },

  async sendSupportRequest(payload: {
    title: string;
    description?: string;
    recipient?: "CELLCO" | "SECRETARIAT";
    has_voice_note?: boolean;
  }) {
    const response = await apiClient.post("/mobile/member/support-request/", payload);
    return response.data;
  },
};

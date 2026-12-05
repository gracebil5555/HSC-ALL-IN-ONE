import { apiClient } from "@/lib/apiClient";
import { extractPaginatedResults } from "@/lib/utils";
import {
  BusinessProfile,
  NetworkProfileType,
  BusinessDomain,
  LegalStatus,
} from "@/types/directory.types";

export const directoryService = {
  async getBusinesses(
    campusId?: string | null,
    filters?: {
      profile_type?: string;
      domain?: string;
      legal_status?: string;
      q?: string;
      scope?: "global" | "campus";
    }
  ): Promise<BusinessProfile[]> {
    try {
      const params: Record<string, string> = {};
      if (filters?.scope === "global") {
        params.scope = "global";
      } else if (campusId && campusId !== "all") {
        params.campus_id = campusId;
      }
      if (filters?.profile_type && filters.profile_type !== "ALL") {
        params.profile_type = filters.profile_type;
      }
      if (filters?.domain && filters.domain !== "ALL") {
        params.domain = filters.domain;
      }
      if (filters?.legal_status && filters.legal_status !== "ALL") {
        params.legal_status = filters.legal_status;
      }
      if (filters?.q?.trim()) {
        params.q = filters.q.trim();
      }
      const response = await apiClient.get<
        BusinessProfile[] | { results: BusinessProfile[] }
      >("/directory/businesses/", { params });
      return extractPaginatedResults(response.data);
    } catch (error) {
      console.error("Erreur lors du chargement du réseau d'affaires:", error);
      return [];
    }
  },

  async createBusiness(payload: {
    business_name: string;
    profile_type: NetworkProfileType;
    domain: BusinessDomain;
    legal_status: LegalStatus;
    category?: string;
    description: string;
    skills_summary?: string;
    experience_years?: number;
    cv_url?: string;
    whatsapp_number: string;
    member: number;
    campus: number;
    is_public?: boolean;
  }): Promise<BusinessProfile> {
    const response = await apiClient.post<BusinessProfile>(
      "/directory/businesses/",
      payload
    );
    return response.data;
  },
};

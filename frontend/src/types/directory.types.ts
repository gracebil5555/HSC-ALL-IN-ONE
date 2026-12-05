export type BusinessCategory =
  | "SERVICES"
  | "TRADE"
  | "TECH"
  | "HEALTH"
  | "ART"
  | "OTHER";

export type NetworkProfileType = "ENTREPRENEUR" | "JOB_SEEKER" | "FREELANCE";

export type BusinessDomain =
  | "ADMIN"
  | "DIGITAL"
  | "INDUSTRY"
  | "COMMERCE"
  | "FINANCE"
  | "HEALTH"
  | "EDUCATION"
  | "AGRO"
  | "ART_MEDIA"
  | "OTHER";

export type LegalStatus =
  | "FORMAL"
  | "INFORMAL"
  | "FREELANCE"
  | "NOT_APPLICABLE";

export interface BusinessProfile {
  id: number;
  campus: number;
  campus_name?: string;
  member: number;
  member_name: string;
  profile_type: NetworkProfileType;
  profile_type_display?: string;
  domain: BusinessDomain;
  domain_display?: string;
  legal_status: LegalStatus;
  legal_status_display?: string;
  business_name: string;
  category: BusinessCategory;
  category_display?: string;
  description: string;
  skills_summary?: string;
  experience_years?: number;
  cv_url?: string | null;
  whatsapp_number: string;
  whatsapp_link: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

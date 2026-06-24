export type Role = "admin" | "owner" | "evaluator" | "viewer";
export type RfpStatus =
  | "draft" | "issued" | "responses" | "evaluating" | "consensus" | "awarded" | "closed";
export type SectionKind = "technical" | "commercial";
export type ResponseType = "scored" | "boolean" | "text" | "price";

export const RFP_STATUS_FLOW: RfpStatus[] = [
  "draft", "issued", "responses", "evaluating", "consensus", "awarded", "closed",
];
export const STATUS_LABEL: Record<RfpStatus, string> = {
  draft: "Draft",
  issued: "Issued",
  responses: "Responses In",
  evaluating: "Evaluating",
  consensus: "Consensus",
  awarded: "Awarded",
  closed: "Closed",
};

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  active?: number;
  created_at?: string;
}

export interface Rfp {
  id: number;
  code: string;
  title: string;
  description: string;
  category: string;
  status: RfpStatus;
  owner_id: number | null;
  owner_name?: string;
  score_max: number;
  technical_weight: number;
  commercial_weight: number;
  awarded_vendor_id: number | null;
  created_at: string;
  issued_at: string | null;
  closed_at: string | null;
  vendor_count?: number;
  section_count?: number;
}

export interface Question {
  id: number;
  section_id: number;
  code: string;
  text: string;
  guidance: string;
  response_type: ResponseType;
  weight: number;
  is_mandatory: number;
  sort_order: number;
}

export interface Section {
  id: number;
  rfp_id: number;
  name: string;
  description: string;
  kind: SectionKind;
  weight: number;
  sort_order: number;
  questions: Question[];
}

export interface RfpDetail extends Rfp {
  sections: Section[];
  evaluators: { id: number; name: string; email: string }[];
  owner: { id: number; name: string; email: string } | null;
}

export interface Vendor {
  id: number;
  rfp_id: number;
  name: string;
  contact: string;
  notes: string;
  status: "active" | "disqualified";
  disqualified_reason: string;
  response_count?: number;
  document_count?: number;
}

export interface VendorResponseRow {
  question_id: number;
  code: string;
  text: string;
  response_type: ResponseType;
  is_mandatory: number;
  section_name: string;
  section_kind: SectionKind;
  response_text: string | null;
  response_value: number | null;
}

export interface MyScore {
  vendor_id: number;
  question_id: number;
  value: number;
  comment: string;
}

export interface QuestionResult {
  question_id: number;
  code: string;
  text: string;
  response_type: ResponseType;
  is_mandatory: boolean;
  weight: number;
  effective: number | null;
  normalized: number | null;
  evaluator_count: number;
  mandatory_failed: boolean;
}
export interface SectionResult {
  section_id: number;
  name: string;
  kind: SectionKind;
  weight: number;
  normalized: number | null;
  questions: QuestionResult[];
}
export interface VendorResult {
  vendor_id: number;
  vendor_name: string;
  status: string;
  disqualified: boolean;
  knockout_reasons: string[];
  technical_pct: number | null;
  commercial_pct: number | null;
  overall_pct: number | null;
  rank: number | null;
  sections: SectionResult[];
}
export interface ResultsResponse {
  rfp: {
    id: number; title: string; status: RfpStatus; score_max: number;
    technical_weight: number; commercial_weight: number; awarded_vendor_id: number | null;
  };
  results: VendorResult[];
}

export interface TemplateSummary {
  id: number;
  name: string;
  description: string;
  category: string;
  is_builtin: number;
  created_at: string;
}

export interface AuditEntry {
  id: number;
  user_name: string;
  rfp_id?: number;
  entity_type: string;
  entity_id: number | null;
  action: string;
  detail: string;
  created_at: string;
}

export interface ScoreMatrix {
  evaluators: { id: number; name: string }[];
  scores: { vendor_id: number; question_id: number; evaluator_id: number; value: number; comment: string }[];
  consensus: { vendor_id: number; question_id: number; value: number; comment: string }[];
}

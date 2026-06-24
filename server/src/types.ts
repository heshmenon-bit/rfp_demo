// Shared domain types and enums.

export type Role = "admin" | "owner" | "evaluator" | "viewer";
export type RfpStatus =
  | "draft"
  | "issued"
  | "responses"
  | "evaluating"
  | "consensus"
  | "awarded"
  | "closed";
export type SectionKind = "technical" | "commercial";
export type ResponseType = "scored" | "boolean" | "text" | "price";

export const RFP_STATUS_FLOW: RfpStatus[] = [
  "draft",
  "issued",
  "responses",
  "evaluating",
  "consensus",
  "awarded",
  "closed",
];

export interface User {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  active: number;
  created_at: string;
}

export interface Rfp {
  id: number;
  code: string;
  title: string;
  description: string;
  category: string;
  status: RfpStatus;
  owner_id: number | null;
  score_max: number;
  technical_weight: number;
  commercial_weight: number;
  awarded_vendor_id: number | null;
  created_at: string;
  issued_at: string | null;
  closed_at: string | null;
}

export interface Section {
  id: number;
  rfp_id: number;
  name: string;
  description: string;
  kind: SectionKind;
  weight: number;
  sort_order: number;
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

export interface Vendor {
  id: number;
  rfp_id: number;
  name: string;
  contact: string;
  notes: string;
  status: "active" | "disqualified";
  disqualified_reason: string;
  created_at: string;
}

// A questionnaire template definition (stored as JSON in templates.definition).
export interface TemplateDefinition {
  score_max: number;
  technical_weight: number;
  commercial_weight: number;
  sections: {
    name: string;
    description?: string;
    kind: SectionKind;
    weight: number;
    questions: {
      code: string;
      text: string;
      guidance?: string;
      response_type: ResponseType;
      weight: number;
      is_mandatory?: boolean;
    }[];
  }[];
}

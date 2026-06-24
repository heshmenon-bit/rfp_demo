import type {
  AuditEntry, MyScore, ResultsResponse, Rfp, RfpDetail, ScoreMatrix,
  Section, TemplateSummary, User, Vendor, VendorResponseRow,
} from "./types";

async function req<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: options.body ? { "Content-Type": "application/json" } : {},
    ...options,
  });
  if (res.status === 401) throw new ApiError("Not authenticated", 401);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { const b = await res.json(); if (b?.error) msg = b.error; } catch { /* */ }
    throw new ApiError(msg, res.status);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  return (ct.includes("application/json") ? res.json() : (undefined as any)) as Promise<T>;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

const j = (body: unknown) => JSON.stringify(body);

export const api = {
  // auth
  login: (email: string, password: string) =>
    req<{ user: User }>("/api/auth/login", { method: "POST", body: j({ email, password }) }),
  logout: () => req<void>("/api/auth/logout", { method: "POST" }),
  me: () => req<{ user: User }>("/api/auth/me"),

  // users
  listUsers: () => req<User[]>("/api/users"),
  createUser: (data: Partial<User> & { password: string }) =>
    req<User>("/api/users", { method: "POST", body: j(data) }),
  updateUser: (id: number, data: Partial<User> & { password?: string }) =>
    req<User>(`/api/users/${id}`, { method: "PUT", body: j(data) }),

  // templates
  listTemplates: () => req<TemplateSummary[]>("/api/templates"),
  deleteTemplate: (id: number) => req<void>(`/api/templates/${id}`, { method: "DELETE" }),

  // rfps
  listRfps: () => req<Rfp[]>("/api/rfps"),
  getRfp: (id: number) => req<RfpDetail>(`/api/rfps/${id}`),
  createRfp: (data: Record<string, unknown>) =>
    req<Rfp>("/api/rfps", { method: "POST", body: j(data) }),
  updateRfp: (id: number, data: Record<string, unknown>) =>
    req<Rfp>(`/api/rfps/${id}`, { method: "PUT", body: j(data) }),
  deleteRfp: (id: number) => req<void>(`/api/rfps/${id}`, { method: "DELETE" }),
  setStatus: (id: number, status: string, awarded_vendor_id?: number) =>
    req<Rfp>(`/api/rfps/${id}/status`, { method: "POST", body: j({ status, awarded_vendor_id }) }),
  saveAsTemplate: (id: number, name: string) =>
    req<TemplateSummary>(`/api/rfps/${id}/save-as-template`, { method: "POST", body: j({ name }) }),

  // sections & questions
  addSection: (rfpId: number, data: Record<string, unknown>) =>
    req<Section>(`/api/rfps/${rfpId}/sections`, { method: "POST", body: j(data) }),
  updateSection: (sid: number, data: Record<string, unknown>) =>
    req<Section>(`/api/rfps/sections/${sid}`, { method: "PUT", body: j(data) }),
  deleteSection: (sid: number) =>
    req<void>(`/api/rfps/sections/${sid}`, { method: "DELETE" }),
  addQuestion: (sid: number, data: Record<string, unknown>) =>
    req(`/api/rfps/sections/${sid}/questions`, { method: "POST", body: j(data) }),
  updateQuestion: (qid: number, data: Record<string, unknown>) =>
    req(`/api/rfps/questions/${qid}`, { method: "PUT", body: j(data) }),
  deleteQuestion: (qid: number) =>
    req<void>(`/api/rfps/questions/${qid}`, { method: "DELETE" }),

  // evaluators
  assignEvaluator: (rfpId: number, userId: number) =>
    req(`/api/rfps/${rfpId}/evaluators`, { method: "POST", body: j({ user_id: userId }) }),
  unassignEvaluator: (rfpId: number, userId: number) =>
    req<void>(`/api/rfps/${rfpId}/evaluators/${userId}`, { method: "DELETE" }),

  // vendors
  listVendors: (rfpId: number) => req<Vendor[]>(`/api/rfps/${rfpId}/vendors`),
  addVendor: (rfpId: number, data: Record<string, unknown>) =>
    req<Vendor>(`/api/rfps/${rfpId}/vendors`, { method: "POST", body: j(data) }),
  updateVendor: (id: number, data: Record<string, unknown>) =>
    req<Vendor>(`/api/vendors/${id}`, { method: "PUT", body: j(data) }),
  deleteVendor: (id: number) => req<void>(`/api/vendors/${id}`, { method: "DELETE" }),
  disqualifyVendor: (id: number, reason: string) =>
    req<Vendor>(`/api/vendors/${id}/disqualify`, { method: "POST", body: j({ reason }) }),
  reinstateVendor: (id: number) =>
    req<Vendor>(`/api/vendors/${id}/reinstate`, { method: "POST", body: j({}) }),
  vendorResponses: (id: number) => req<VendorResponseRow[]>(`/api/vendors/${id}/responses`),
  setResponse: (id: number, data: Record<string, unknown>) =>
    req(`/api/vendors/${id}/responses`, { method: "PUT", body: j(data) }),
  importResponses: async (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/vendors/${id}/import-responses`, { method: "POST", body: fd, credentials: "include" });
    if (!res.ok) throw new ApiError((await res.json().catch(() => ({}))).error ?? "Import failed", res.status);
    return res.json() as Promise<{ matched: number; unmatched: number }>;
  },
  listDocuments: (id: number) =>
    req<{ id: number; original_name: string; size: number; uploaded_at: string }[]>(`/api/vendors/${id}/documents`),
  uploadDocument: async (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/vendors/${id}/documents`, { method: "POST", body: fd, credentials: "include" });
    if (!res.ok) throw new ApiError("Upload failed", res.status);
    return res.json();
  },

  // scoring & consensus
  myScores: (rfpId: number) => req<MyScore[]>(`/api/rfps/${rfpId}/my-scores`),
  setScore: (data: Record<string, unknown>) =>
    req("/api/scores", { method: "PUT", body: j(data) }),
  scoreMatrix: (rfpId: number) => req<ScoreMatrix>(`/api/rfps/${rfpId}/scores-matrix`),
  setConsensus: (data: Record<string, unknown>) =>
    req("/api/consensus", { method: "PUT", body: j(data) }),
  progress: (rfpId: number) =>
    req<{ total: number; progress: { evaluator_id: number; name: string; done: number; total: number }[] }>(`/api/rfps/${rfpId}/progress`),

  // results & audit
  results: (rfpId: number) => req<ResultsResponse>(`/api/rfps/${rfpId}/results`),
  rfpAudit: (rfpId: number) => req<AuditEntry[]>(`/api/rfps/${rfpId}/audit`),
  globalAudit: () => req<AuditEntry[]>("/api/audit"),
};

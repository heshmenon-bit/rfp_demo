import type { TemplateDefinition } from "./types.js";

export interface BuiltinTemplate {
  name: string;
  description: string;
  category: string;
  definition: TemplateDefinition;
}

// Reusable questionnaire templates seeded for UOB technology supplier evaluations.
// Each uses a 0–5 scoring scale with a 70/30 technical/commercial split.
export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    name: "Agile Professional Services",
    description:
      "Evaluation of suppliers providing agile delivery teams and professional services.",
    category: "Professional Services",
    definition: {
      score_max: 5,
      technical_weight: 70,
      commercial_weight: 30,
      sections: [
        {
          name: "Eligibility & Compliance",
          kind: "technical",
          weight: 0,
          description: "Mandatory pass/fail gates. Failure disqualifies the supplier.",
          questions: [
            {
              code: "M1",
              text: "Confirms experience delivering for a MAS-regulated financial institution.",
              response_type: "boolean",
              weight: 1,
              is_mandatory: true,
            },
            {
              code: "M2",
              text: "Agrees to UOB information security, data confidentiality and outsourcing policy.",
              response_type: "boolean",
              weight: 1,
              is_mandatory: true,
            },
            {
              code: "M3",
              text: "Able to provide resources based in / compliant with Singapore data residency requirements.",
              response_type: "boolean",
              weight: 1,
              is_mandatory: true,
            },
          ],
        },
        {
          name: "Capability & Experience",
          kind: "technical",
          weight: 30,
          questions: [
            { code: "T1.1", text: "Depth of agile delivery experience and relevant case studies.", response_type: "scored", weight: 3, guidance: "Look for comparable scale and domain (banking)." },
            { code: "T1.2", text: "Certified agile practitioners (Scrum, SAFe) and engineering maturity.", response_type: "scored", weight: 2 },
            { code: "T1.3", text: "Demonstrated ability to scale teams up and down on demand.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Delivery Approach",
          kind: "technical",
          weight: 25,
          questions: [
            { code: "T2.1", text: "Quality of proposed delivery methodology and ways of working.", response_type: "scored", weight: 3 },
            { code: "T2.2", text: "Tooling, automation and engineering practices (CI/CD, testing).", response_type: "scored", weight: 2 },
            { code: "T2.3", text: "Approach to knowledge transfer and avoiding lock-in.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Talent & Resourcing",
          kind: "technical",
          weight: 25,
          questions: [
            { code: "T3.1", text: "Calibre of proposed CVs / named resources.", response_type: "scored", weight: 3 },
            { code: "T3.2", text: "Ramp-up time and backfill / retention strategy.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Governance & Risk",
          kind: "technical",
          weight: 20,
          questions: [
            { code: "T4.1", text: "Delivery governance, reporting and escalation model.", response_type: "scored", weight: 2 },
            { code: "T4.2", text: "Security, IP and confidentiality controls.", response_type: "scored", weight: 2 },
            { code: "T4.3", text: "References / referee details.", response_type: "text", weight: 1 },
          ],
        },
        {
          name: "Commercial",
          kind: "commercial",
          weight: 100,
          questions: [
            { code: "C1", text: "Blended day rate (SGD).", response_type: "price", weight: 3, guidance: "Lower is better; auto-normalised." },
            { code: "C2", text: "Total estimated engagement cost (SGD).", response_type: "price", weight: 2 },
            { code: "C3", text: "Commercial flexibility and value-adds.", response_type: "scored", weight: 1 },
          ],
        },
      ],
    },
  },
  {
    name: "DevSecOps Cloud",
    description:
      "Evaluation of suppliers for DevSecOps platform and cloud engineering services.",
    category: "Cloud & Platform",
    definition: {
      score_max: 5,
      technical_weight: 75,
      commercial_weight: 25,
      sections: [
        {
          name: "Eligibility & Compliance",
          kind: "technical",
          weight: 0,
          description: "Mandatory pass/fail gates. Failure disqualifies the supplier.",
          questions: [
            { code: "M1", text: "Holds ISO 27001 certification (evidence attached).", response_type: "boolean", weight: 1, is_mandatory: true },
            { code: "M2", text: "Holds SOC 2 Type II or equivalent attestation.", response_type: "boolean", weight: 1, is_mandatory: true },
            { code: "M3", text: "Supports deployment within Singapore region / approved data residency.", response_type: "boolean", weight: 1, is_mandatory: true },
            { code: "M4", text: "Complies with MAS TRM guidelines for cloud and outsourcing.", response_type: "boolean", weight: 1, is_mandatory: true },
          ],
        },
        {
          name: "Security & Controls",
          kind: "technical",
          weight: 30,
          questions: [
            { code: "T1.1", text: "Shift-left security: SAST/DAST/SCA integration into pipelines.", response_type: "scored", weight: 3 },
            { code: "T1.2", text: "Secrets management, key rotation and policy-as-code.", response_type: "scored", weight: 3 },
            { code: "T1.3", text: "Container / image hardening and supply-chain security (SBOM).", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "CI/CD & Automation",
          kind: "technical",
          weight: 25,
          questions: [
            { code: "T2.1", text: "Maturity of CI/CD tooling and pipeline orchestration.", response_type: "scored", weight: 3 },
            { code: "T2.2", text: "Infrastructure-as-code and environment provisioning.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Cloud Architecture",
          kind: "technical",
          weight: 25,
          questions: [
            { code: "T3.1", text: "Multi-cloud / hybrid architecture capability (AWS, Azure, GCP).", response_type: "scored", weight: 3 },
            { code: "T3.2", text: "Resilience, DR and high-availability design.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Observability & SRE",
          kind: "technical",
          weight: 20,
          questions: [
            { code: "T4.1", text: "Monitoring, logging and alerting approach.", response_type: "scored", weight: 2 },
            { code: "T4.2", text: "SRE practices, SLOs and incident management.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Commercial",
          kind: "commercial",
          weight: 100,
          questions: [
            { code: "C1", text: "Annual platform / licensing cost (SGD).", response_type: "price", weight: 3 },
            { code: "C2", text: "Professional services / implementation cost (SGD).", response_type: "price", weight: 2 },
            { code: "C3", text: "Pricing transparency and scalability terms.", response_type: "scored", weight: 1 },
          ],
        },
      ],
    },
  },
  {
    name: "AI in SDM uplift (SDM5 → SDM6)",
    description:
      "Evaluation of suppliers to embed AI capabilities and uplift the Software Delivery Method from SDM5 to SDM6.",
    category: "AI & Delivery Transformation",
    definition: {
      score_max: 5,
      technical_weight: 70,
      commercial_weight: 30,
      sections: [
        {
          name: "Eligibility & Compliance",
          kind: "technical",
          weight: 0,
          description: "Mandatory pass/fail gates. Failure disqualifies the supplier.",
          questions: [
            { code: "M1", text: "Adheres to responsible AI / model governance principles and can evidence them.", response_type: "boolean", weight: 1, is_mandatory: true },
            { code: "M2", text: "Complies with data privacy (PDPA) and UOB data handling requirements.", response_type: "boolean", weight: 1, is_mandatory: true },
            { code: "M3", text: "No training of models on UOB confidential data without explicit consent.", response_type: "boolean", weight: 1, is_mandatory: true },
          ],
        },
        {
          name: "AI / ML Capability",
          kind: "technical",
          weight: 30,
          questions: [
            { code: "T1.1", text: "Proven AI/GenAI capability applied to software delivery (code, test, docs).", response_type: "scored", weight: 3 },
            { code: "T1.2", text: "Model evaluation, guardrails and hallucination mitigation.", response_type: "scored", weight: 2 },
            { code: "T1.3", text: "MLOps / LLMOps tooling and lifecycle management.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "SDM Uplift Approach (SDM5 → SDM6)",
          kind: "technical",
          weight: 30,
          questions: [
            { code: "T2.1", text: "Clarity and credibility of the SDM5→SDM6 uplift roadmap.", response_type: "scored", weight: 3, guidance: "Assess maturity-model understanding and measurable outcomes." },
            { code: "T2.2", text: "Approach to measuring delivery productivity uplift (e.g. DORA metrics).", response_type: "scored", weight: 2 },
            { code: "T2.3", text: "Integration with existing UOB toolchain and SDLC.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Adoption & Change",
          kind: "technical",
          weight: 25,
          questions: [
            { code: "T3.1", text: "Change management, training and developer enablement plan.", response_type: "scored", weight: 3 },
            { code: "T3.2", text: "Sustainability / hand-over so UOB can run it independently.", response_type: "scored", weight: 2 },
          ],
        },
        {
          name: "Governance & Risk",
          kind: "technical",
          weight: 15,
          questions: [
            { code: "T4.1", text: "AI risk, bias and auditability controls.", response_type: "scored", weight: 2 },
            { code: "T4.2", text: "Reference deployments at comparable institutions.", response_type: "text", weight: 1 },
          ],
        },
        {
          name: "Commercial",
          kind: "commercial",
          weight: 100,
          questions: [
            { code: "C1", text: "Total programme cost (SGD).", response_type: "price", weight: 3 },
            { code: "C2", text: "Ongoing run / licensing cost per annum (SGD).", response_type: "price", weight: 2 },
            { code: "C3", text: "Commercial model alignment to value / outcomes.", response_type: "scored", weight: 1 },
          ],
        },
      ],
    },
  },
];

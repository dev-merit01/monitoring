export type Contract = "CEO" | "BC" | "Strategic";
export type Section = "A1" | "A2" | "B" | "C" | "D";
export type Quarter = 1 | 2 | 3 | 4;
export type Period = Quarter | "H1" | "FY";
export type Rating = 1 | 2 | 3 | 4 | 5 | 6;
export type ReviewStatus =
  | "Draft"
  | "With department head"
  | "Pending"
  | "Under review"
  | "Verified"
  | "Qualified"
  | "Returned";
export type Rag =
  | "Achieved"
  | "Within ALV"
  | "Off-track"
  | "Incomplete"
  | "Not reported"
  | "No target";
export type Assessment =
  "Unverified" | "Fully supported" | "Partly supported" | "Contradicted";
export interface Indicator {
  id: string;
  name: string;
  department: string;
  contract: Contract;
  section: Section;
  unit: string;
  weight: number;
  aggregation: "Sum" | "Latest";
  direction: "Higher" | "Lower";
  annualTarget: number | null;
  targets: (number | null)[];
  alv: number | null;
  context: string[];
}
export interface SourceReference {
  documentTitle: string;
  pageSection: string;
  period: string;
}
export interface QuarterlyReturn {
  indicatorId: string;
  quarter: Quarter;
  actual: number | null;
  comment: string;
  variance: string;
  correctiveAction: string;
  source: SourceReference;
  status: ReviewStatus;
  assessment: Assessment;
  reviewerNote: string;
  flagged: boolean;
}
export interface RatingsLog {
  indicatorId: string;
  period: Period;
  self: Rating | null;
  consultant: Rating | null;
  agreed: Rating | null;
}
export interface NarrativeLog {
  indicatorId: string;
  period: Period;
  rationale: string;
  actor: string;
  at: string;
  agreed: Rating;
}
export interface ErrorLog {
  indicatorId: string;
  quarter: Quarter;
  reason: string;
  actor: string;
  at: string;
}
export interface SourceLog extends SourceReference {
  requestId?: string;
  indicatorId: string;
  quarter: Quarter;
}
export interface Ruleset {
  id: "approved" | "legacy";
  label: string;
  above: number;
  exceptional: number;
  defaultAlv: number;
}
export interface PilotState {
  indicators: Indicator[];
  returns: QuarterlyReturn[];
  ratings: RatingsLog[];
  narratives: NarrativeLog[];
  errors: ErrorLog[];
  sources: SourceLog[];
  rulesets: Ruleset[];
  activeRuleset: Ruleset["id"];
  published: boolean;
  cycle: ReportingCycle;
  workflow: WorkflowEvent[];
  requests: InformationRequest[];
  templates: RequestTemplate[];
  packs: PublishedPack[];
  secretariatSignoff: { actor: string; at: string; note: string } | null;
}
export interface Notice {
  id: number;
  text: string;
  tone: "good" | "danger" | "warning";
}

export interface WorkflowEvent {
  id: string;
  entity: string;
  quarter?: Quarter;
  actor: string;
  at: string;
  action: string;
  detail: string;
}
export interface ReportingCycle {
  quarter: Quarter;
  asOf: string;
  holidays: string[];
}
export type RequestStatus =
  "Awaiting response" | "Submitted" | "Verified" | "Returned" | "Escalated";
export interface InformationRequest {
  id: string;
  title: string;
  department: string;
  assignee: string;
  deadline: string;
  instructions: string;
  templateId: string;
  indicatorId: string;
  quarter: Quarter;
  status: RequestStatus;
  response: string;
  source: SourceReference;
  receivedAt: string | null;
}
export interface RequestTemplate {
  id: string;
  name: string;
  instructions: string;
  days: number;
}
export interface PublishedPack {
  id: string;
  quarter: Quarter;
  ruleset: Ruleset["id"];
  actor: string;
  at: string;
  ceo: number | null;
  board: number | null;
  coverage: number;
  status: "Published";
}

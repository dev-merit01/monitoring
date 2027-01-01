import type {
  InformationRequest,
  RequestTemplate,
  WorkflowEvent,
  QuarterlyReturn,
} from "../types";
export const templates: RequestTemplate[] = [
  {
    id: "T-01",
    name: "Revenue reconciliation",
    instructions:
      "Provide the verified quarterly ledger total, reconcile differences and cite the source.",
    days: 5,
  },
  {
    id: "T-02",
    name: "Survey methodology",
    instructions:
      "Provide the survey method, period, source and measurement limitations.",
    days: 5,
  },
  {
    id: "T-03",
    name: "Operational report",
    instructions:
      "Provide the requested operational results, causes of variances and source references.",
    days: 3,
  },
];
function request(
  id: string,
  title: string,
  department: string,
  assignee: string,
  deadline: string,
  indicatorId: string,
  status: InformationRequest["status"],
  templateId: string,
): InformationRequest {
  return {
    id,
    title,
    department,
    assignee,
    deadline,
    indicatorId,
    quarter: 3,
    status,
    templateId,
    instructions: templates.find((t) => t.id === templateId)!.instructions,
    response:
      status === "Submitted" || status === "Verified"
        ? "Quarterly reconciliation submitted for review."
        : "",
    source: {
      documentTitle:
        status === "Submitted" || status === "Verified"
          ? title + " register"
          : "",
      pageSection:
        status === "Submitted" || status === "Verified" ? "Section 2" : "",
      period: "Q3 2026",
    },
    receivedAt:
      status === "Submitted" || status === "Verified" ? "2026-10-15" : null,
  };
}
export const requests: InformationRequest[] = [
  request(
    "REQ-001",
    "Licensing revenue bank reconciliation",
    "Licensing",
    "Licensing data owner",
    "2026-10-19",
    "CEO-01",
    "Submitted",
    "T-01",
  ),
  request(
    "REQ-002",
    "Audience survey sampling methodology",
    "Research & Strategy",
    "Research data owner",
    "2026-10-20",
    "CEO-03",
    "Verified",
    "T-02",
  ),
  request(
    "REQ-003",
    "Commercial campaign variance report",
    "Commercial",
    "Commercial data owner",
    "2026-10-19",
    "CEO-02",
    "Awaiting response",
    "T-01",
  ),
  request(
    "REQ-004",
    "Internal audit recommendations register",
    "Audit",
    "Internal audit officer",
    "2026-10-16",
    "CEO-14",
    "Escalated",
    "T-03",
  ),
  request(
    "REQ-005",
    "Studio delivery milestone report",
    "Engineering",
    "Engineering data owner",
    "2026-10-26",
    "CEO-04",
    "Awaiting response",
    "T-03",
  ),
];
export function seededEvents(returns: QuarterlyReturn[]): WorkflowEvent[] {
  return [
    ...returns
      .filter((r) => r.actual !== null)
      .flatMap((r) => {
        const at =
          r.quarter === 2 ? "2026-07-14T10:00:00Z" : "2026-10-14T10:00:00Z";
        const base = { entity: r.indicatorId, quarter: r.quarter, at };
        const events: WorkflowEvent[] = [
          {
            ...base,
            id: r.indicatorId + ":" + r.quarter + ":submit",
            actor: "Sample department officer",
            action: "Submitted",
            detail: "Quarterly result and source reference submitted.",
          },
          {
            ...base,
            id: r.indicatorId + ":" + r.quarter + ":head",
            actor: "Sample department head",
            action: "Head signed off",
            detail: "Forwarded to M&E for verification.",
          },
        ];
        if (r.status === "Verified")
          events.push({
            ...base,
            id: r.indicatorId + ":" + r.quarter + ":verify",
            actor: "Sample M&E reviewer",
            action: "Verified",
            detail: "Evidence fully supported.",
          });
        return events;
      }),
    ...requests.map((r) => ({
      id: r.id + ":create",
      entity: r.id,
      quarter: r.quarter,
      actor: "Sample M&E manager",
      at: "2026-10-12T08:00:00Z",
      action: "Request created",
      detail: r.title,
    })),
  ];
}

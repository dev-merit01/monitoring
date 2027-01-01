import { requests, templates, seededEvents } from "./workflow";
import type {
  Indicator,
  PilotState,
  Quarter,
  QuarterlyReturn,
  RatingsLog,
  Section,
} from "../types";
const departmentalNames = [
  "Licensing revenue",
  "Commercial marketing revenue",
  "Audience reach",
  "Prime-time content delivery",
  "Audience satisfaction",
  "Radio transmission availability",
  "Television transmission availability",
  "Digital platform engagement",
  "News bulletin punctuality",
  "Local content production",
  "Regional coverage",
  "Revenue collection efficiency",
  "Customer response time",
  "Internal audit cure rate",
  "Staff training completion",
  "Digital archive cataloguing",
  "Broadcast equipment maintenance",
  "Studio availability",
  "Advertising retention",
  "Licence renewal compliance",
  "Public service broadcasts",
  "News production turnaround",
  "Programme quality",
  "Online video reach",
  "Community outreach",
  "Procurement turnaround",
  "Budget execution",
  "Operating cost control",
  "Risk register updates",
  "Financial reporting",
  "Statutory compliance",
  "Regional language programming",
  "Engineering incident resolution",
  "Fleet availability",
  "Cybersecurity reviews",
  "Website uptime",
  "Employee engagement",
  "Skills development",
  "Talent retention",
  "Content accessibility",
  "Transmission expansion",
  "Audience research completion",
  "Stakeholder engagement",
  "Records management",
  "Strategic plan progress",
];
const boardNames = [
  "Strategic vision compliance",
  "Shareholder value",
  "Board mandate delivery",
  "Audience trust survey",
  "Stakeholder perception survey",
  "Service satisfaction survey",
  "Institutional reputation survey",
  "Board resolutions actioned",
  "Committee performance reviews",
  "Board attendance",
  "Governance policy review",
  "Risk oversight",
  "Internal control effectiveness",
  "Audit recommendations closed",
  "Regulatory compliance",
  "Ethics declarations",
  "Financial statements reviewed",
  "Resource mobilisation",
  "Budget oversight",
  "Revenue strategy review",
  "Capital allocation oversight",
  "Investment review",
  "Succession planning",
  "Director development",
  "Public accountability",
  "Stakeholder consultation",
  "Programme oversight",
];
const departments = [
  "Licensing",
  "Commercial",
  "Research & Strategy",
  "TV Productions",
  "Engineering",
  "Finance",
  "Audit",
  "Human Resources",
];
const section = (i: number, n: number): Section =>
  (["A1", "A2", "B", "C", "D"] as const)[Math.min(4, Math.floor((i * 5) / n))];
export function blankReturn(id: string, quarter: Quarter): QuarterlyReturn {
  return {
    indicatorId: id,
    quarter,
    actual: null,
    comment: "",
    variance: "",
    correctiveAction: "",
    source: {
      documentTitle: "",
      pageSection: "",
      period: "Q" + quarter + " 2026",
    },
    status: "Draft",
    assessment: "Unverified",
    reviewerNote: "",
    flagged: false,
  };
}
export function seedPilot(): PilotState {
  const indicators: Indicator[] = [
    ...departmentalNames.map((name, i): Indicator => {
      const target =
        i === 0 ? 45 : i === 1 ? 6.85 : i === 2 ? 55 : i === 13 ? 70 : 100;
      const aggregation = i < 2 ? "Sum" : "Latest";
      return {
        id: "CEO-" + String(i + 1).padStart(2, "0"),
        name,
        department:
          i === 0
            ? "Licensing"
            : i === 1
              ? "Commercial"
              : i === 2
                ? "Research & Strategy"
                : i === 13
                  ? "Audit"
                  : departments[i % departments.length],
        contract: "CEO",
        section: section(i, 45),
        unit: i < 2 ? "USD million" : "%",
        weight:
          i < 14
            ? i === 0
              ? 5
              : i === 1
                ? 4
                : i === 2
                  ? 6
                  : i === 13
                    ? 4
                    : i === 5
                      ? 3
                      : 1
            : i < 20
              ? 3
              : 2,
        aggregation,
        direction: "Higher",
        annualTarget: aggregation === "Sum" ? 4 * target : target,
        targets: Array.from({ length: 4 }, () => (i >= 39 ? null : target)),
        alv: null,
        context: i === 2 ? ["RBM-2"] : i === 3 ? ["PRJ-0001", "RBM-1"] : [],
      };
    }),
    ...boardNames.map((name, i): Indicator => ({
      id: "BC-" + String(i + 1).padStart(2, "0"),
      name,
      department: "Board Secretariat",
      contract: "BC",
      section: section(i, 27),
      unit: "%",
      weight:
        i >= 3 && i <= 6 ? [2, 3, 3, 4][i - 3] : i === 0 ? 9 : i < 15 ? 4 : 3,
      aggregation: "Latest",
      direction: "Higher",
      annualTarget: 100,
      targets: [100, i >= 22 ? null : 100, 100, 100],
      alv: null,
      context: [],
    })),
    {
      id: "SP-01",
      name: "Strategic delivery context",
      department: "Research & Strategy",
      contract: "Strategic",
      section: "D",
      unit: "%",
      weight: 0,
      aggregation: "Latest",
      direction: "Higher",
      annualTarget: null,
      targets: [null, null, null, null],
      alv: null,
      context: ["RBM-3", "RBM-4", "Arising Matters"],
    },
  ];
  // Preserve contracted totals without fractional rounding; mock weights are illustrative.
  for (const [contract, total] of [
    ["CEO", 100],
    ["BC", 103],
  ] as const) {
    const rows = indicators.filter((i) => i.contract === contract);
    rows[rows.length - 1].weight +=
      total - rows.reduce((a, r) => a + r.weight, 0);
  }
  const returns: QuarterlyReturn[] = indicators.flatMap((i, index) =>
    ([1, 2, 3, 4] as const).map((q) => {
      const r = blankReturn(i.id, q);
      const target = i.targets[q - 1];
      const sample = i.contract === "CEO" && q === 3 && index < 14;
      const board =
        i.contract === "BC" &&
        q === 2 &&
        [0, 1, 2, 7, 8, 9, 10, 11, 12, 15, 16, 17, 19].includes(index - 45);
      if ((sample || board) && target !== null) {
        r.actual =
          index === 0
            ? 47.9
            : index === 1
              ? 5.7
              : index === 2
                ? 54.2
                : index === 13
                  ? 27.5
                  : target *
                    (index % 4 === 0 ? 0.72 : index % 4 === 1 ? 1.32 : 1.12);
        r.status =
          index % 5 === 0
            ? "Pending"
            : index % 5 === 1
              ? "Under review"
              : "Verified";
        r.comment = "Quarterly performance reported by the department.";
        r.source = {
          documentTitle: i.name + " — quarterly register",
          pageSection: "Section 2",
          period: "Q" + q + " 2026",
        };
        if (r.status === "Verified") r.assessment = "Fully supported";
      }
      if (
        !sample &&
        !board &&
        target !== null &&
        ((i.contract === "CEO" && q === 3 && index !== 14 && index !== 15) ||
          (i.contract === "BC" && q === 2))
      )
        r.comment = "Return in progress; measurement outstanding.";
      return r;
    }),
  );
  const ratings: RatingsLog[] = [
    ...(
      [
        ["BC-01", 4],
        ["BC-02", 3],
        ["BC-03", 3],
        ["BC-09", 4],
      ] as const
    ).map(([indicatorId, agreed]): RatingsLog => ({
      indicatorId,
      period: "H1",
      self: null,
      consultant: null,
      agreed,
    })),
    {
      indicatorId: "CEO-01",
      period: 3,
      self: 5,
      consultant: null,
      agreed: null,
    },
    {
      indicatorId: "CEO-03",
      period: 3,
      self: 4,
      consultant: 4,
      agreed: null,
    },
    {
      indicatorId: "CEO-05",
      period: 3,
      self: 4,
      consultant: null,
      agreed: null,
    },
    {
      indicatorId: "CEO-09",
      period: 3,
      self: 4,
      consultant: null,
      agreed: null,
    },
    {
      indicatorId: "CEO-02",
      period: 3,
      self: 4,
      consultant: null,
      agreed: null,
    },
    {
      indicatorId: "CEO-14",
      period: 3,
      self: 4,
      consultant: null,
      agreed: null,
    },
    ...boardNames.slice(3, 7).map((_, i): RatingsLog => ({
      indicatorId: "BC-" + String(i + 4).padStart(2, "0"),
      period: "H1",
      self: i === 0 ? 3 : 2,
      consultant: null,
      agreed: null,
    })),
  ];
  return {
    indicators,
    returns,
    ratings,
    narratives: [],
    errors: [],
    sources: returns
      .filter((r) => r.source.documentTitle)
      .map((r) => ({
        indicatorId: r.indicatorId,
        quarter: r.quarter,
        ...r.source,
      })),
    rulesets: [
      {
        id: "approved",
        label: "Approved Rules v2.1",
        above: 1.1,
        exceptional: 1.3,
        defaultAlv: 0.1,
      },
      {
        id: "legacy",
        label: "Workbook Testing v1.0",
        above: 1.1,
        exceptional: 1.3,
        defaultAlv: 0.1,
      },
    ],
    activeRuleset: "approved",
    published: false,
    cycle: { quarter: 3, asOf: "2026-10-20", holidays: [] },
    requests: requests.map((r) => ({ ...r, source: { ...r.source } })),
    templates: templates.map((t) => ({ ...t })),
    workflow: seededEvents(returns),
    packs: [],
    secretariatSignoff: null,
  };
}

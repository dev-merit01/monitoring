import { seedActivities } from "../../modules/portfolio/demo";
import { emptyPortfolio } from "../../modules/portfolio/workflow";
import { directory, emptyGov } from "./governance";

import type { State } from "./index";

export function seedPilot(s: State) {
  const demo = seedActivities({ ...s, portfolio: emptyPortfolio() }).portfolio!;
  const portfolio = (s.portfolio ??= emptyPortfolio());
  for (const p of demo.projects)
    if (!portfolio.projects.some((r) => r.id === p.id || r.title === p.title))
      portfolio.projects.push(p);
  for (const i of demo.issues)
    if (!portfolio.issues.some((r) => r.id === i.id || r.title === i.title))
      portfolio.issues.push(i);
  portfolio.activitiesSeeded = true;
  const period = "Q1 2027",
    defs = (s.performance ??= []);
  const project = (id: string) =>
    portfolio.projects.find(
      (p) =>
        p.id === id ||
        p.title === demo.projects.find((r) => r.id === id)?.title,
    )!.id;
  const bind = (
    id: string,
    name: string,
    projectId: string,
    method:
      | "weighted_project_completion"
      | "verified_count_or_sum"
      | "manual_approved_measurement",
    unit: string,
    target: number,
    direction: "higher_is_better" | "lower_is_better" = "higher_is_better",
  ) => {
    if (!defs.some((k) => k.period === period && k.id === id))
      defs.push({
        id,
        name,
        period,
        projectId: project(projectId),
        pillar: 0,
        weight: 25,
        unit,
        target,
        baseline: 0,
        actual: null,
        verified: false,
        calculation_method: method,
        direction,
      });
  };
  bind(
    "PILOT-HD",
    "Pockets Hill verified physical completion",
    "RBM-1",
    "weighted_project_completion",
    "%",
    100,
  );
  bind(
    "PILOT-DTT",
    "Transmitters commissioned",
    "RBM-3",
    "verified_count_or_sum",
    "Transmitters",
    8,
  );
  bind(
    "PILOT-OUTAGE",
    "Outage hours",
    "RBM-3",
    "manual_approved_measurement",
    "Hours",
    12,
    "lower_is_better",
  );
  // Fictional verified UAT returns give each remaining pillar a period baseline.
  const measurements = (s.measurements ??= []);
  for (const [kpi, value, by] of [
    ["KPI-4", 52, "studio-head"],
    ["KPI-5", 85, "finance-head"],
    ["KPI-8", 90, "digital-head"],
  ] as const) {
    const id = "pilot-2027-q1-" + kpi;
    if (
      !measurements.some(
        (m) => m.id === id || (m.kpi === kpi && m.period === period),
      )
    )
      measurements.push({
        id,
        kpi,
        period,
        value,
        by,
        approved_by: "reviewer",
        evidence_ref: "Q1 UAT rehearsal · " + kpi,
      });
  }
  const g = (s.governance ??= emptyGov());
  const staffIds = new Set([
    "manager",
    "reviewer",
    "ebt-tv-manager",
    "ebt-tv-chief",
    "digital-head",
    "finance-head",
    "digital",
    "secretary",
    "ceo",
  ]);
  for (const person of directory(g)) {
    if (
      staffIds.has(person.id) &&
      !g.staff.some((p) => p.id === person.id || p.name === person.name)
    )
      g.staff.push({
        ...person,
        user_id: null,
        email: person.email || person.id + "@zbc-uat.example",
      });
  }
  if (!g.decisions.some((d) => d.id === "BRD-2027-04"))
    g.decisions.push({
      id: "BRD-2027-04",
      date: "2027-01-14",
      forum: "ZBC Main Board",
      meeting: "Q1 commissioning review",
      title: "Confirm studio and transmission readiness",
      minutes:
        "Submit signed commissioning records for both engineering workstreams.",
      due: "2027-03-25",
      owner: "digital",
      owners: ["digital", "ebt-tv-manager"],
      by: "manager",
      link: project("RBM-1"),
      closed: false,
      signoff: "secretary",
    });
  return s;
}

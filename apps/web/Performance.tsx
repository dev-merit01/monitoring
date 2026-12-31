"use client";
import { useEffect, useState } from "react";
import { Drawer } from "../../packages/ui";
import { identity, isHead, roster } from "../../packages/shared";
import {
  metrics,
  executiveScorecard,
  reportingPeriods,
  pillars,
  rating,
  thresholds,
  score,
  type Period,
  type Metric,
  type Kpi,
} from "../../packages/shared/performance";
import type { Screen } from "./Workspace";
import { Choice } from "./PortfolioControls";
import "./performance.css";

const pct = (v: number | null) =>
  v === null ? "—" : Number(v.toFixed(1)) + "%";
const flag = (label: string) => (
  <span className="rb-status" data-status={label}>
    {label}
  </span>
);
export function Segments({
  items,
  value,
  change,
}: {
  items: string[];
  value: string;
  change: (v: string) => void;
}) {
  return (
    <div className="rb-segments" role="group" aria-label="Choose view">
      {items.map((v) => (
        <button key={v} aria-pressed={value === v} onClick={() => change(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
function PeriodChoice({
  options,
  period,
  change,
}: {
  options: Period[];
  period: Period;
  change: (p: Period) => void;
}) {
  return (
    <Choice
      label="Reporting period"
      options={options}
      value={period}
      change={(v) => change(v as Period)}
    />
  );
}
function Table({
  heads,
  children,
}: {
  heads: string[];
  children: React.ReactNode;
}) {
  return (
    <div
      className="rb-scroll"
      tabIndex={0}
      role="region"
      aria-label={heads[0] + " table"}
    >
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function exportPack(
  title: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const escape = (v: string | number) =>
    '"' +
    String(v)
      .replace(/^[=+@-]/, (s) => "'" + s)
      .replaceAll('"', '""') +
    '"';
  const url = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF" +
          [headers, ...rows].map((r) => r.map(escape).join(",")).join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = title + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Editor({ x, k, close }: { x: Screen; k: Kpi; close: () => void }) {
  const [draft, set] = useState<Kpi>(k);
  function patch<K extends keyof Kpi>(key: K, value: Kpi[K]) {
    set((d) => ({ ...d, [key]: value }));
  }
  return (
    <Drawer
      className="rb-modal"
      title={k.id ? "Edit KPI" : "Add KPI"}
      onClose={close}
    >
      <form
        className="rb-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await x.run(
              { type: "performanceKpi", metric: draft },
              "Indicator saved.",
            )
          )
            close();
        }}
      >
        <label>
          Indicator name
          <input
            required
            minLength={2}
            maxLength={150}
            value={draft.name}
            onChange={(e) => patch("name", e.target.value)}
          />
        </label>
        <label>
          Strategic pillar
          <select
            value={draft.pillar}
            onChange={(e) => patch("pillar", Number(e.target.value))}
          >
            {pillars.map((p, i) => (
              <option key={p.title} value={i}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Measurement unit
          <input
            required
            maxLength={30}
            value={draft.unit}
            onChange={(e) => patch("unit", e.target.value)}
          />
        </label>
        {(["baseline", "target", "weight"] as const).map((key) => (
          <label key={key}>
            {key === "weight"
              ? "Relative weight"
              : key[0].toUpperCase() + key.slice(1)}
            <input
              type="number"
              required
              min={key === "target" || key === "weight" ? 0.01 : 0}
              max={key === "weight" ? 100 : undefined}
              step="any"
              value={draft[key] ?? ""}
              onChange={(e) =>
                set((d) => ({
                  ...d,
                  [key]: Number(e.target.value),
                  verified: false,
                }))
              }
            />
          </label>
        ))}
        <label>
          Linked project
          <select
            value={draft.projectId}
            onChange={(e) => patch("projectId", e.target.value)}
          >
            <option value="">None</option>
            {x.state.portfolio?.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} · {p.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Calculation method
          <select
            value={draft.calculation_method ?? "manual_approved_measurement"}
            onChange={(e) =>
              patch(
                "calculation_method",
                e.target.value as Kpi["calculation_method"],
              )
            }
          >
            <option value="manual_approved_measurement">
              Approved measurement
            </option>
            <option value="verified_count_or_sum">
              Verified numeric output
            </option>
            <option value="weighted_project_completion">
              Weighted project completion
            </option>
          </select>
        </label>
        <label>
          Direction
          <select
            value={draft.direction ?? "higher_is_better"}
            onChange={(e) =>
              patch("direction", e.target.value as Kpi["direction"])
            }
          >
            <option value="higher_is_better">Higher is better</option>
            <option value="lower_is_better">Lower is better</option>
          </select>
        </label>
        {x.requestError && <p role="alert">{x.requestError}</p>}
        <button className="rb-primary" disabled={x.busy}>
          Save Changes
        </button>
      </form>
    </Drawer>
  );
}
export function Strategic({ x }: { x: Screen }) {
  const [period, setPeriod] = useState<Period>("Q4 2026"),
    [edit, setEdit] = useState<Kpi | null>(null);
  useEffect(() => {
    const [p, id] = (x.returnId ?? "").split("/");
    if (reportingPeriods(x.state).includes(p as Period) && id) {
      setPeriod(p as Period);
      requestAnimationFrame(() => {
        const row = document.getElementById("indicator-" + id);
        row?.closest("details")?.setAttribute("open", "");
        row?.focus();
      });
    }
  }, [x.returnId]);
  const [measurement, setMeasurement] = useState<Metric | null>(null);
  const rows = metrics(x.state, period),
    by = pillars.map((_, i) => rows.filter((k) => k.pillar === i)),
    scores = by.map(score);
  const canEdit = rows.some((k) => k.allowed_actions?.includes("editTarget"));
  const pending =
    x.state.measurements?.filter(
      (m) => m.period === period && m.allowed_actions?.includes("approve"),
    ) ?? [];
  const actions =
    canEdit ||
    rows.some((k) => k.allowed_actions?.includes("submitMeasurement")) ||
    pending.length > 0;
  const measured = scores.filter((v): v is number => v !== null);
  const overall = measured.length
    ? measured.reduce((a, b) => a + b, 0) / measured.length
    : null;
  const project = (id: string) =>
    x.state.portfolio?.projects.find((p) => p.id === id);
  return (
    <section className="rb">
      <header>
        <div>
          <h1>Strategic Pillars &amp; KPIs</h1>
          <p>
            Indicator attainment and project alignment across the four strategic
            pillars
          </p>
        </div>
        <div className="rb-controls">
          <PeriodChoice
            options={reportingPeriods(x.state)}
            period={period}
            change={setPeriod}
          />
          {canEdit && (
            <button
              className="rb-primary"
              onClick={() =>
                setEdit({
                  period,
                  id: "",
                  name: "",
                  pillar: 0,
                  baseline: 0,
                  target: 100,
                  actual: null,
                  weight: 1,
                  unit: "%",
                  verified: false,
                  projectId: "",
                })
              }
            >
              + Add KPI
            </button>
          )}
        </div>
      </header>
      <div className="rb-stats">
        {[
          ["Active Strategic Pillars", by.filter((r) => r.length).length],
          ["Overall KPI Attainment", pct(overall)],
          [
            "KPIs On Track",
            rows.filter(
              (r) =>
                rating(score([r]), thresholds(x.state, period)) === "On Track",
            ).length,
          ],
          [
            "KPIs Requiring Intervention",
            rows.filter((r) =>
              ["At Risk", "Off Track"].includes(
                rating(score([r]), thresholds(x.state, period)),
              ),
            ).length,
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {by.map((data, i) => (
        <details className="rb-card" key={i}>
          <summary>
            <div>
              <small>Strategic pillar {i + 1}</small>
              <h2>{pillars[i].title}</h2>
              <p>Pillar owner · {pillars[i].owner}</p>
            </div>
            <div className="rb-measure">
              <b>{pct(scores[i])}</b>
              <progress
                max="100"
                value={scores[i] ?? 0}
                aria-label="Weighted score"
              />
            </div>
            <span>
              {
                new Set(
                  data
                    .filter((k) => project(k.projectId))
                    .map((k) => k.projectId),
                ).size
              }{" "}
              linked projects
            </span>
            {flag(rating(scores[i], thresholds(x.state, period)))}
            <span aria-hidden>⌄</span>
          </summary>
          <Table
            heads={[
              "Indicator name",
              "Baseline",
              "Target",
              "Actual",
              "Variance",
              "Status",
              "Linked projects",
              ...(actions ? ["Actions"] : []),
            ]}
          >
            {data.map((k) => (
              <tr id={"indicator-" + k.id} tabIndex={-1} key={k.id}>
                <td>
                  <b>{k.name}</b>
                  <small>
                    {k.unit} · Weight {k.weight}
                    {k.sample ? " · Demo baseline" : ""}
                  </small>
                </td>
                <td>{k.baseline}</td>
                <td>{k.target}</td>
                <td>{k.actual ?? "—"}</td>
                <td>
                  {k.actual === null
                    ? "—"
                    : Number((k.actual - k.target).toFixed(2))}
                </td>
                <td>{flag(rating(score([k]), thresholds(x.state, period)))}</td>
                <td>
                  {project(k.projectId) ? (
                    <button onClick={() => x.go("projects", k.projectId)}>
                      {k.projectId}
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
                {actions && (
                  <td>
                    {k.allowed_actions?.includes("editTarget") && (
                      <button
                        aria-label={"Edit " + k.name}
                        onClick={() => {
                          const {
                            id,
                            name,
                            pillar,
                            unit,
                            baseline,
                            target,
                            weight,
                            projectId,
                            period,
                            calculation_method,
                            direction,
                          } = k;
                          setEdit({
                            id,
                            name,
                            pillar,
                            unit,
                            baseline,
                            target,
                            weight,
                            projectId,
                            period,
                            calculation_method,
                            direction,
                            verified: false,
                            actual: null,
                          });
                        }}
                      >
                        Edit
                      </button>
                    )}
                    {k.allowed_actions?.includes("submitMeasurement") && (
                      <button onClick={() => setMeasurement(k)}>
                        Submit actual
                      </button>
                    )}
                    {pending
                      .filter((m) => m.kpi === k.id)
                      .map((m) => (
                        <button
                          key={m.id}
                          disabled={x.busy}
                          title={m.evidence_ref}
                          onClick={() =>
                            x.run(
                              { type: "measurement", op: "approve", id: m.id },
                              "Measurement approved.",
                            )
                          }
                        >
                          Approve {m.value} {k.unit} · {m.evidence_ref}
                        </button>
                      ))}
                  </td>
                )}
              </tr>
            ))}
          </Table>
        </details>
      ))}
      {measurement && (
        <Drawer
          className="rb-modal"
          title={measurement.name}
          onClose={() => setMeasurement(null)}
        >
          <form
            className="rb-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await x.run(
                  {
                    type: "measurement",
                    op: "submit",
                    id: crypto.randomUUID(),
                    kpi: measurement.id,
                    period,
                    value: Number(f.get("value")),
                    evidence_ref: f.get("evidence"),
                  },
                  "Measurement submitted for review.",
                )
              )
                setMeasurement(null);
            }}
          >
            <label>
              Measured actual ({measurement.unit})
              <input required name="value" type="number" min="0" step="any" />
            </label>
            <label>
              Evidence reference
              <input required name="evidence" maxLength={500} />
            </label>
            <button className="rb-primary" disabled={x.busy}>
              Submit for review
            </button>
            {x.requestError && <p role="alert">{x.requestError}</p>}
          </form>
        </Drawer>
      )}
      {edit && <Editor x={x} k={edit} close={() => setEdit(null)} />}
    </section>
  );
}

const executiveTabs = [
  "CEO Scorecard",
  "Board Chair Scorecard",
  "Employee Performance",
];
const units = [
  "Engineering",
  "News & Current Affairs",
  "Digital Platforms",
  "Commercial",
  "Finance & Admin",
];
function unit(dept: string) {
  if (dept.startsWith("EBT")) return units[0];
  if (["Radio Services", "News and Current Affairs", "Studio"].includes(dept))
    return units[1];
  if (["Digital", "IT"].includes(dept)) return units[2];
  if (["Outreach", "Procurement"].includes(dept)) return units[3];
  return units[4];
}
function employeeRows(x: Screen, period: Period) {
  const [start, end] =
    period === "FY 2026"
      ? ["2026-01-01", "2026-12-31"]
      : period === "Q4 2026"
        ? ["2026-10-01", "2026-12-31"]
        : ["2027-01-01", "2027-03-31"];
  return Object.values(roster)
    .filter(
      (p) =>
        p.id === x.actor ||
        ["manager", "ceo", "coo"].includes(x.actor) ||
        ((isHead(x.actor) || x.actor.startsWith("director-")) &&
          p.dept === identity(x.actor).dept),
    )
    .map((p) => {
      const work = (x.state.portfolio?.projects ?? []).flatMap((pr) =>
        pr.milestones
          .filter((m) => m.owner === p.id && m.due >= start && m.due <= end)
          .map((m) => ({ ...m, project: pr.title })),
      );
      const complete = work.filter((m) => m.status === "Verified"),
        dated = complete.filter((m) => m.verifiedOn);
      const weight = (m: (typeof work)[number]) => m.weight ?? 1;
      const sum = work.reduce((a, m) => a + weight(m), 0);
      const composite = sum
        ? (100 * complete.reduce((a, m) => a + weight(m), 0)) / sum
        : null;
      return {
        p,
        work,
        composite,
        onTime: dated.length
          ? (100 * dated.filter((m) => m.verifiedOn! <= m.due).length) /
            dated.length
          : null,
        status: rating(composite, thresholds(x.state, period)),
      };
    })
    .sort(
      (a, b) =>
        b.work.length - a.work.length || a.p.name.localeCompare(b.p.name),
    );
}
export function Scorecards({ x }: { x: Screen }) {
  const [period, periodTo] = useState<Period>("Q4 2026"),
    [tab, setTab] = useState(executiveTabs[0]),
    [dept, setDept] = useState("All departments"),
    [status, setStatus] = useState("All statuses"),
    [selected, setSelected] = useState("");
  const employees = employeeRows(x, period),
    emp = employees.find((e) => e.p.id === selected),
    staff = tab === executiveTabs[2],
    chair = tab === executiveTabs[1];
  const filtered = employees.filter(
    (e) =>
      (dept === "All departments" || unit(e.p.dept) === dept) &&
      (status === "All statuses" || e.status === status),
  );
  const data = metrics(x.state, period);
  const { rows, overall } = executiveScorecard(data, chair);
  const who = identity(chair ? "chair" : "ceo");
  function pack() {
    if (staff)
      exportPack(
        "Employee performance " + period,
        [
          "Name",
          "Department",
          "Deliverables",
          "On-time completion",
          "Composite score",
          "Status",
        ],
        filtered.map((e) => [
          e.p.name,
          e.p.dept,
          e.work.length,
          pct(e.onTime),
          pct(e.composite),
          e.status,
        ]),
      );
    else
      exportPack(
        tab + " " + period,
        [
          "Executive",
          "Reporting period",
          "Objective",
          "Weight (%)",
          "Metric",
          "Target",
          "Actual",
          "Unit",
          "Weighted objective score",
          "Verification",
        ],
        rows.flatMap((r) =>
          r.kpis.map((k) => [
            who.name,
            period,
            r.title,
            r.weight,
            k.name,
            k.target,
            k.actual ?? "",
            k.unit,
            pct(r.contribution),
            r.verification,
          ]),
        ),
      );
  }
  return (
    <section className="rb">
      <header>
        <div>
          <h1>Executive Scorecards</h1>
          <p>
            Quarterly performance ratings, weighted objectives, and
            accountability metrics
          </p>
        </div>
        <div className="rb-controls">
          <PeriodChoice
            options={reportingPeriods(x.state)}
            period={period}
            change={periodTo}
          />
          <button className="rb-primary" onClick={pack}>
            Export Pack
          </button>
        </div>
      </header>
      <Segments items={executiveTabs} value={tab} change={setTab} />
      {staff ? (
        <>
          <div className="rb-controls rb-box">
            <Choice
              label="Department / Unit"
              value={dept}
              options={["All departments", ...units]}
              change={setDept}
            />
            <Choice
              label="Rating status"
              value={status}
              options={[
                "All statuses",
                "On Track",
                "At Risk",
                "Off Track",
                "Awaiting data",
              ]}
              change={setStatus}
            />
          </div>
          <div className="rb-card">
            <Table
              heads={[
                "Staff name & role",
                "Department",
                "Assigned deliverables",
                "On-time completion",
                "Composite score",
                "Status",
                "Scorecard",
              ]}
            >
              {filtered.map((e) => (
                <tr key={e.p.id}>
                  <td>
                    <b>{e.p.name}</b>
                    <small>{e.p.role}</small>
                  </td>
                  <td>{e.p.dept}</td>
                  <td>{e.work.length}</td>
                  <td>{pct(e.onTime)}</td>
                  <td>{pct(e.composite)}</td>
                  <td>{flag(e.status)}</td>
                  <td>
                    <button onClick={() => setSelected(e.p.id)}>
                      View Scorecard
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
            {!filtered.length && <p>No staff match these filters.</p>}
          </div>
        </>
      ) : (
        <>
          <div className="rb-card rb-exec">
            <div>
              <small>
                {who.role} · {period}
              </small>
              <h2>{who.name}</h2>
              <p>
                Composite attainment ·{" "}
                {data.some((k) => k.sample)
                  ? "Includes demonstration indicators"
                  : "Recorded indicators"}
              </p>
            </div>
            <div>
              <strong>{pct(overall)}</strong>{" "}
              {flag(rating(overall, thresholds(x.state, period)))}
            </div>
            <div className="rb-breakdown" aria-label="Pillar weights">
              {rows.map((r, i) => (
                <span
                  key={r.title}
                  style={{ flex: r.weight }}
                  title={r.title + " · " + r.weight + "%"}
                >
                  P{i + 1} · {r.weight}%
                </span>
              ))}
            </div>
          </div>
          <div className="rb-card">
            <h2 className="rb-title">Key result areas</h2>
            <Table
              heads={[
                "Strategic objective",
                "Weight",
                "Key performance metric",
                "Target vs. actual",
                "Weighted score",
                "Verification status",
              ]}
            >
              {rows.map((r) => (
                <tr key={r.title}>
                  <td>
                    <b>{r.title}</b>
                  </td>
                  <td>{r.weight}%</td>
                  <td>
                    {r.kpis.map((k) => (
                      <p key={k.id}>{k.name}</p>
                    ))}
                  </td>
                  <td>
                    {r.kpis.map((k) => (
                      <p key={k.id}>
                        {k.target} / {k.actual ?? "—"} {k.unit}
                      </p>
                    ))}
                  </td>
                  <td>{pct(r.contribution)}</td>
                  <td>{flag(r.verification)}</td>
                </tr>
              ))}
            </Table>
          </div>
        </>
      )}
      {emp && (
        <Drawer
          className="rb-modal"
          title={emp.p.name}
          subtitle={emp.p.role + " · " + emp.p.dept + " · " + period}
          onClose={() => setSelected("")}
        >
          <strong>Delivery score · {pct(emp.composite)}</strong>
          <p>
            Based on verified deliverable weights. On-time completion uses
            verified dates where recorded.
          </p>
          {emp.work.length ? (
            emp.work.map((m) => (
              <section key={m.id}>
                <b>{m.title}</b>
                <p>
                  {m.project} · Due {m.due} · {m.status}
                </p>
              </section>
            ))
          ) : (
            <p>No project deliverables due in this period.</p>
          )}
          <button onClick={() => setSelected("")}>Close</button>
        </Drawer>
      )}
    </section>
  );
}

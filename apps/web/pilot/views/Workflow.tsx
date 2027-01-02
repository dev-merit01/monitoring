import { useState } from "react";
import {
  DataTable,
  Drawer,
  Field,
  MetricCard,
  Panel,
  PilotButton,
  PilotPage,
  StatusBadge,
  usePilot,
} from "../components";
import { checkpoints, workflowSummary } from "../utils/workflow";
import type { Quarter, ReportingCycle } from "../types";
export function Workflow({ go }: { go: (page: string) => void }) {
  const { state, run } = usePilot(),
    [editor, setEditor] = useState<ReportingCycle | null>(null),
    [holidays, setHolidays] = useState("");
  const cycle = state.cycle,
    dates = checkpoints(cycle),
    s = workflowSummary(state, cycle.quarter);
  const steps = [
    ["Open & auto-create", s.created, "Returns generated", dates.close],
    ["Department draft", s.draft, "Draft / returned", dates.submission],
    ["Head sign-off", s.head, "Awaiting department head", dates.submission],
    ["M&E verification", s.review, "Pending review", dates.verification],
    [
      "Moderation",
      s.pendingModeration,
      "Unresolved rating flags",
      "After WD15",
    ],
    [
      "Lock & publish",
      state.published ? 1 : 0,
      state.published ? "Published" : "Awaiting approval",
      "After moderation",
    ],
  ] as const;
  return (
    <PilotPage
      title="Reporting Cycle & Checkpoints"
      subtitle="Quarterly workflow, working-day deadlines and automation"
      actions={
        <>
          <PilotButton
            action="configure-cycle"
            disabled={state.published}
            onClick={() => {
              setEditor({ ...cycle });
              setHolidays(cycle.holidays.join(", "));
            }}
          >
            Configure calendar
          </PilotButton>
          <PilotButton
            action="automation"
            primary
            disabled={state.published}
            onClick={() =>
              void run(
                "automation",
                { type: "automation" },
                "Simulation completed · workflow log updated.",
              )
            }
          >
            Run automation simulation
          </PilotButton>
        </>
      }
    >
      <div className="pilot-grid">
        <MetricCard
          label="Reporting quarter"
          value={"Q" + cycle.quarter + " 2026"}
          detail={"As of " + cycle.asOf}
        />
        <MetricCard
          label="WD10 submission"
          value={dates.submission}
          detail="Department submission & sign-off"
        />
        <MetricCard
          label="WD15 verification"
          value={dates.verification}
          detail="M&E review"
        />
        <MetricCard
          label="Verification coverage"
          value={s.total ? Math.round((s.verified / s.total) * 100) + "%" : "—"}
          detail={s.verified + " / " + s.total + " targeted returns"}
        />
      </div>
      <Panel
        title="Quarterly workflow tracker"
        subtitle="Live counts from the selected-quarter pilot records"
      >
        <div className="pilot-cycle">
          {steps.map(([name, count, detail, due], i) => (
            <article className="pilot-step" key={name}>
              <small>Stage {i + 1}</small>
              <h3>{name}</h3>
              <strong>{count}</strong>
              <small>{detail}</small>
              <small>{due}</small>
            </article>
          ))}
        </div>
        <div className="pilot-actions">
          <PilotButton
            action="generate"
            disabled={state.published}
            onClick={() =>
              void run(
                "generate",
                { type: "generate" },
                "Quarterly returns generated; existing records preserved.",
              )
            }
          >
            Generate missing returns
          </PilotButton>
          <PilotButton action="returns" onClick={() => go("indicators")}>
            Departmental returns
          </PilotButton>
          <PilotButton action="review" onClick={() => go("action-queue")}>
            Open review queue
          </PilotButton>
        </div>
      </Panel>
      <Panel title="Department checkpoint register">
        <DataTable
          name="Department reporting progress"
          headers={[
            "Department",
            "Targeted",
            "Draft / returned",
            "Head review",
            "M&E review",
            "Verified",
            "Qualified",
            "Due status",
          ]}
        >
          {[...new Set(state.indicators.map((i) => i.department))].map((d) => {
            const rows = state.returns.filter(
              (r) =>
                r.quarter === cycle.quarter &&
                state.indicators.some(
                  (i) =>
                    i.id === r.indicatorId &&
                    i.department === d &&
                    i.targets[cycle.quarter - 1] !== null,
                ),
            );
            const targeted = state.indicators.filter(
              (i) =>
                i.department === d && i.targets[cycle.quarter - 1] !== null,
            ).length;
            const missing = targeted - rows.length;
            const count = (...statuses: string[]) =>
              rows.filter((r) => statuses.includes(r.status)).length;
            const late =
              (missing + count("Draft", "Returned", "With department head") >
                0 &&
                cycle.asOf > dates.submission) ||
              (count("Pending", "Under review") > 0 &&
                cycle.asOf > dates.verification);
            return (
              <tr key={d}>
                <td>{d}</td>
                <td>{targeted}</td>
                <td>{missing + count("Draft", "Returned")}</td>
                <td>{count("With department head")}</td>
                <td>{count("Pending", "Under review")}</td>
                <td>{count("Verified")}</td>
                <td>{count("Qualified")}</td>
                <td>
                  <StatusBadge
                    status={
                      !targeted
                        ? "No target"
                        : late
                          ? "Overdue"
                          : count("Verified", "Qualified") === targeted
                            ? count("Qualified")
                              ? "Qualified"
                              : "Verified"
                            : "In progress"
                    }
                  />
                </td>
              </tr>
            );
          })}
        </DataTable>
      </Panel>
      <div className="pilot-grid two">
        <Panel title="Automation rules">
          {[
            [
              "Quarter closes",
              "Create missing quarterly returns and notify owners",
            ],
            ["Two working days before WD10 / WD15", "Queue reminders"],
            ["One working day overdue", "Escalate outstanding work"],
            ["Δ ≥ 2", "Flag ratings for moderation"],
            ["Off-track indicator", "Require corrective action"],
          ].map(([trigger, action]) => (
            <div className="pilot-event" key={trigger}>
              <b>{trigger}</b>
              <p>{action}</p>
              <StatusBadge status="Simulation enabled" />
            </div>
          ))}
        </Panel>
        <Panel
          title="Linked strategic delivery"
          subtitle="Project milestones provide supporting context for KPIs"
        >
          <DataTable
            name="Projects linked to KPIs"
            headers={["Project / matter", "Linked indicator"]}
          >
            {state.indicators
              .filter((i) => i.context.length)
              .flatMap((i) =>
                i.context.map((c) => (
                  <tr key={i.id + c}>
                    <td>{c}</td>
                    <td>
                      {i.id} · {i.name}
                    </td>
                  </tr>
                )),
              )}
          </DataTable>
          <PilotButton action="projects" onClick={() => go("projects")}>
            Open Activities & Issues
          </PilotButton>
          <p className="pilot-muted">
            Project and CapEx values carry zero scorecard weight.
          </p>
        </Panel>
      </div>
      <Panel title="Automation history">
        <div className="pilot-history">
          {state.workflow
            .filter((e) =>
              [
                "Owner notified",
                "Reminder queued",
                "Escalation queued",
                "Corrective action required",
                "Returns generated",
              ].includes(e.action),
            )
            .slice(-30)
            .reverse()
            .map((e) => (
              <div className="pilot-event" key={e.id}>
                <b>
                  {e.entity} · {e.action}
                </b>
                <p>{e.detail}</p>
                <small>{e.at.slice(0, 16).replace("T", " ")}</small>
              </div>
            ))}
        </div>
      </Panel>
      {editor && (
        <Drawer
          title="Configure reporting calendar"
          onClose={() => setEditor(null)}
        >
          <form
            className="pilot-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run(
                  "cycle",
                  {
                    type: "cycle",
                    cycle: {
                      ...editor,
                      holidays: holidays
                        .split(",")
                        .map((d) => d.trim())
                        .filter(Boolean),
                    },
                  },
                  "Calendar updated.",
                )
              )
                setEditor(null);
            }}
          >
            <Field label="Quarter">
              <select
                value={editor.quarter}
                onChange={(e) =>
                  setEditor({
                    ...editor,
                    quarter: Number(e.target.value) as Quarter,
                  })
                }
              >
                {[1, 2, 3, 4].map((q) => (
                  <option key={q} value={q}>
                    Q{q} 2026
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Simulation date">
              <input
                required
                type="date"
                value={editor.asOf}
                onChange={(e) => setEditor({ ...editor, asOf: e.target.value })}
              />
            </Field>
            <Field label="Additional non-working dates, comma-separated YYYY-MM-DD">
              <textarea
                value={holidays}
                onChange={(e) => setHolidays(e.target.value)}
              />
            </Field>
            <p>
              Weekends are excluded automatically. Enter approved Zimbabwe
              public holidays and any additional closure dates before using the
              calendar for official reporting.
            </p>
            <PilotButton action="cycle" primary type="submit">
              Save calendar
            </PilotButton>
          </form>
        </Drawer>
      )}
    </PilotPage>
  );
}

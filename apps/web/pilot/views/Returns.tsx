import { useState } from "react";
import {
  DataTable,
  Drawer,
  Panel,
  PilotButton,
  PilotPage,
  StatusBadge,
  usePilot,
} from "../components";
import { evaluate } from "../utils/scoring";
import { checkpoints } from "../utils/workflow";
import { blankReturn } from "../data/seed";
import type { Quarter, QuarterlyReturn } from "../types";
const editable = (row: QuarterlyReturn) =>
  ["Draft", "Returned"].includes(row.status);
export function Returns({ openReview }: { openReview: () => void }) {
  const { state, run, notify, busy } = usePilot();
  const [department, setDepartment] = useState("All departments"),
    [quarter, setQuarter] = useState<Quarter>(state.cycle.quarter),
    [drafts, setDrafts] = useState<Record<string, QuarterlyReturn>>({}),
    [confirm, setConfirm] = useState<QuarterlyReturn["status"] | null>(null);
  const key = (id: string) => id + ":" + quarter;
  const indicators = state.indicators.filter(
    (i) => department === "All departments" || i.department === department,
  );
  const rowFor = (id: string) =>
    drafts[key(id)] ??
    state.returns.find((r) => r.indicatorId === id && r.quarter === quarter) ??
    blankReturn(id, quarter);
  const [actualText, setActualText] = useState<Record<string, string>>({});
  function patch(id: string, values: Partial<QuarterlyReturn>) {
    setDrafts((d) => ({
      ...d,
      [key(id)]: { ...(d[key(id)] ?? rowFor(id)), ...values },
    }));
  }
  const rows = indicators.map((i) => rowFor(i.id)),
    writable = rows.filter(editable),
    changed = writable.filter((r) => drafts[key(r.indicatorId)] !== undefined);
  const missing = writable.filter(
    (r) =>
      r.actual !== null &&
      (!r.source.documentTitle.trim() ||
        !r.source.pageSection.trim() ||
        !r.source.period.trim()),
  ).length;
  const missingActions = writable.filter((r) => {
    const i = state.indicators.find((v) => v.id === r.indicatorId)!;
    return (
      r.actual !== null &&
      evaluate(
        {
          ...state,
          returns: [
            ...state.returns.filter(
              (v) => v.indicatorId !== r.indicatorId || v.quarter !== r.quarter,
            ),
            r,
          ],
        },
        i,
        r.quarter,
      ).rag === "Off-track" &&
      (!r.correctiveAction.trim() || !r.variance.trim())
    );
  }).length;
  async function save(stage: QuarterlyReturn["status"]) {
    const chosen =
      stage === "Draft"
        ? changed
        : writable.filter(
            (r) =>
              r.actual !== null ||
              drafts[key(r.indicatorId)] !== undefined ||
              r.status === "Returned" ||
              state.workflow.some(
                (e) =>
                  e.entity === r.indicatorId &&
                  e.quarter === r.quarter &&
                  e.action === "Draft saved",
              ),
          );
    if (!chosen.length) {
      notify("Enter a return before submitting.", "warning");
      return;
    }
    if (
      await run(
        "save-" + stage,
        { type: "returns", rows: chosen, stage },
        stage === "Draft" ? "Draft saved." : "Return submitted · " + stage,
      )
    ) {
      setDrafts((d) =>
        Object.fromEntries(
          Object.entries(d).filter(
            ([k]) => !chosen.some((r) => key(r.indicatorId) === k),
          ),
        ),
      );
      setActualText((old) =>
        Object.fromEntries(
          Object.entries(old).filter(
            ([k]) => !chosen.some((r) => key(r.indicatorId) === k),
          ),
        ),
      );
      setConfirm(null);
    }
  }
  return (
    <PilotPage
      title="Strategic Pillars & KPIs"
      subtitle={
        "Departmental performance return · WD10 due " +
        checkpoints({ ...state.cycle, quarter }).submission
      }
    >
      <Panel
        title="Quarterly return"
        subtitle="Actuals are numeric. Leave unmeasured values blank; source references are recorded in Source_Log."
      >
        <div className="pilot-controls">
          <label>
            Department{" "}
            <select
              value={department}
              disabled={busy !== null}
              onChange={(e) => setDepartment(e.target.value)}
            >
              {[
                "All departments",
                ...new Set(state.indicators.map((i) => i.department)),
              ].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Quarter{" "}
            <select
              value={quarter}
              disabled={busy !== null}
              onChange={(e) => setQuarter(Number(e.target.value) as Quarter)}
            >
              {[1, 2, 3, 4].map((q) => (
                <option key={q} value={q}>
                  Q{q} 2026
                </option>
              ))}
            </select>
          </label>
        </div>
        <DataTable
          name="Departmental entry grid"
          headers={[
            "Indicator",
            "Target / Unit",
            "Aggregation",
            "Actual",
            "Performance comment",
            "Variance explanation",
            "Corrective action",
            "Source reference",
            "Status",
          ]}
        >
          {indicators.map((i) => {
            const r = rowFor(i.id),
              disabled = state.published || busy !== null || !editable(r);
            return (
              <tr key={i.id}>
                <td>
                  <b>
                    {i.id} · {i.name}
                  </b>
                  <div className="pilot-muted">{i.department}</div>
                  {i.context.length > 0 && (
                    <small>Context · {i.context.join(", ")}</small>
                  )}
                </td>
                <td>
                  {i.targets[quarter - 1] ?? "N/A"} · {i.unit}
                </td>
                <td>{i.aggregation}</td>
                <td>
                  <input
                    aria-label={i.id + " actual"}
                    inputMode="decimal"
                    type="text"
                    value={actualText[key(i.id)] ?? r.actual ?? ""}
                    disabled={disabled || i.targets[quarter - 1] === null}
                    onBlur={() => {
                      if (
                        ["-", ".", "-."].includes(actualText[key(i.id)] ?? "")
                      )
                        setActualText((old) => ({ ...old, [key(i.id)]: "" }));
                    }}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (
                        value === "" ||
                        (/^-?\d*(\.\d*)?$/.test(value) &&
                          (["-", ".", "-."].includes(value) ||
                            Number.isFinite(Number(value))))
                      ) {
                        setActualText((old) => ({
                          ...old,
                          [key(i.id)]: value,
                        }));
                        patch(i.id, {
                          actual: ["", "-", ".", "-."].includes(value)
                            ? null
                            : Number(value),
                        });
                      } else
                        notify(
                          "Enter a numeric actual or leave the field blank.",
                          "danger",
                        );
                    }}
                  />
                </td>
                {(["comment", "variance", "correctiveAction"] as const).map(
                  (k, j) => (
                    <td key={k}>
                      <textarea
                        aria-label={
                          i.id +
                          " " +
                          [
                            "performance comment",
                            "variance explanation",
                            "corrective action",
                          ][j]
                        }
                        disabled={disabled}
                        value={r[k]}
                        onChange={(e) => patch(i.id, { [k]: e.target.value })}
                      />
                    </td>
                  ),
                )}
                <td>
                  <div className="pilot-source">
                    {(["documentTitle", "pageSection", "period"] as const).map(
                      (k, j) => (
                        <input
                          key={k}
                          aria-label={
                            i.id +
                            " " +
                            [
                              "document title",
                              "page or section",
                              "source period",
                            ][j]
                          }
                          placeholder={
                            ["Document title", "Page / section", "Period"][j]
                          }
                          disabled={disabled}
                          value={r.source[k]}
                          onChange={(e) =>
                            patch(i.id, {
                              source: { ...r.source, [k]: e.target.value },
                            })
                          }
                        />
                      ),
                    )}
                  </div>
                </td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
              </tr>
            );
          })}
        </DataTable>
        <div className="pilot-summary">
          <StatusBadge
            status={missing || missingActions ? "Incomplete" : "Validated"}
          />
          <span>
            {changed.length} unsaved changes · {missing} measured returns
            missing source details · {missingActions} off-track returns missing
            explanation or action
          </span>
        </div>
        <div className="pilot-actions">
          <PilotButton
            action="save-Draft"
            disabled={state.published || !changed.length}
            onClick={() => void save("Draft")}
          >
            Save Draft
          </PilotButton>
          <PilotButton
            action="save-With department head"
            disabled={state.published || !!missing || !!missingActions}
            onClick={() => setConfirm("With department head")}
          >
            Submit to Department Head
          </PilotButton>
          <PilotButton primary action="open-review" onClick={openReview}>
            Open Head Review & M&E Queue
          </PilotButton>
        </div>
      </Panel>
      {confirm && (
        <Drawer
          title="Confirm departmental submission"
          onClose={() => setConfirm(null)}
        >
          <p>
            Submit the measured or commented returns in the selected department
            and quarter?
          </p>
          <PilotButton
            primary
            action={"save-" + confirm}
            onClick={() => void save(confirm)}
          >
            Confirm submission
          </PilotButton>
        </Drawer>
      )}
    </PilotPage>
  );
}

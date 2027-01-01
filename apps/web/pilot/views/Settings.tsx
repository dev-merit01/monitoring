import { useState } from "react";
import {
  DataTable,
  Drawer,
  Field,
  MetricCard,
  Panel,
  PilotButton,
  PilotPage,
  usePilot,
} from "../components";
import type { Indicator, Ruleset, Section } from "../types";
import { sections } from "../utils/scoring";
function NewIndicator(): Indicator {
  return {
    id: "",
    name: "",
    department: "",
    contract: "Strategic",
    section: "A1",
    unit: "%",
    weight: 0,
    aggregation: "Latest",
    direction: "Higher",
    annualTarget: null,
    targets: [null, null, null, null],
    alv: null,
    context: [],
  };
}
export function Settings({
  go,
  openConnected,
}: {
  go: (page: string) => void;
  openConnected: () => void;
}) {
  const { state, run, notify } = usePilot();
  const [tab, setTab] = useState<"register" | "weights" | "rules">("register"),
    [query, setQuery] = useState(""),
    [editor, setEditor] = useState<Indicator | null>(null),
    [isNew, setIsNew] = useState(false),
    [rulesEditor, setRulesEditor] = useState<Ruleset | null>(null);
  const active = state.rulesets.find((r) => r.id === state.activeRuleset)!;
  const totals = (contract: Indicator["contract"]) =>
    state.indicators
      .filter((i) => i.contract === contract)
      .reduce((s, i) => s + i.weight, 0);
  function patch<K extends keyof Indicator>(key: K, value: Indicator[K]) {
    setEditor((old) => old && { ...old, [key]: value });
  }
  return (
    <PilotPage
      title="Settings"
      subtitle="Indicator register, contract weighting and parity rules"
    >
      <div className="pilot-grid">
        <MetricCard
          label="Registered indicators"
          value={state.indicators.length}
          detail="Unique indicator IDs"
        />
        <MetricCard
          label="CEO contracted weight"
          value={totals("CEO") + "%"}
          detail={
            state.indicators.filter((i) => i.contract === "CEO").length +
            " KPIs"
          }
        />
        <MetricCard
          label="Board Chair contracted weight"
          value={totals("BC") + "%"}
          detail={
            state.indicators.filter((i) => i.contract === "BC").length + " KPIs"
          }
        />
        <MetricCard
          label="Active ruleset"
          value={active.id === "approved" ? "Approved" : "Legacy"}
          detail={active.label}
        />
      </div>
      <Panel
        title="Reporting configuration"
        subtitle={
          "Q" +
          state.cycle.quarter +
          " 2026 · Pilot calendar and workbook controls"
        }
      >
        <div className="pilot-actions">
          <PilotButton
            action="calendar"
            onClick={() => go("checkpoint-calendar")}
          >
            Reporting calendar
          </PilotButton>
          <PilotButton action="logs" onClick={() => go("pilot-logs")}>
            Workbook & audit logs
          </PilotButton>
          <PilotButton action="connected" onClick={openConnected}>
            Connected settings & access
          </PilotButton>
        </div>
        <p className="pilot-muted">
          Outlook reminders, finance ledger verification and staff directory
          connections are simulated here. Live permissions remain in the
          connected workspace.
        </p>
      </Panel>
      <Panel
        title="Ruleset selection"
        subtitle="Workbook testing compares legacy FY Sum completeness with the approved rule."
      >
        <div className="pilot-actions">
          {state.rulesets.map((r) => (
            <PilotButton
              key={r.id}
              action={"activate-" + r.id}
              disabled={state.published || r.id === state.activeRuleset}
              primary={r.id === state.activeRuleset}
              onClick={() =>
                void run(
                  "activate-" + r.id,
                  { type: "activate", id: r.id },
                  r.label + " activated.",
                )
              }
            >
              {r.label}
              {r.id === state.activeRuleset ? " · Active" : " · Inactive"}
            </PilotButton>
          ))}
        </div>
      </Panel>
      <div className="pilot-tabs">
        {(["register", "weights", "rules"] as const).map((t, index) => (
          <button
            key={t}
            className="btn btn-secondary"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {
              [
                "Indicator register",
                "Contract weighting",
                "ALV / rating thresholds",
              ][index]
            }
          </button>
        ))}
      </div>
      {tab !== "rules" ? (
        <Panel
          title={
            tab === "register" ? "Indicator register" : "Contract weighting"
          }
          actions={
            <PilotButton
              action="create"
              primary
              disabled={state.published}
              onClick={() => {
                setIsNew(true);
                setEditor(NewIndicator());
              }}
            >
              Create indicator
            </PilotButton>
          }
        >
          <Field label="Search indicators">
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <DataTable
            name="Indicator register"
            headers={[
              "ID / Indicator",
              "Department",
              "Contract",
              "Section",
              "Unit",
              "Annual target",
              "Quarter target",
              "Direction",
              "Aggregation",
              "Weight",
              "ALV",
              "Edit",
            ]}
          >
            {state.indicators
              .filter(
                (i) =>
                  (tab === "register" || i.contract !== "Strategic") &&
                  [i.name, i.id, i.department]
                    .join(" ")
                    .toLowerCase()
                    .includes(query.toLowerCase()),
              )
              .map((i) => (
                <tr key={i.id}>
                  <td>
                    {i.id}
                    <br />
                    {i.name}
                  </td>
                  <td>{i.department}</td>
                  <td>{i.contract}</td>
                  <td>{i.section}</td>
                  <td>{i.unit}</td>
                  <td>{i.annualTarget ?? "—"}</td>
                  <td>{i.targets[state.cycle.quarter - 1] ?? "—"}</td>
                  <td>{i.direction}</td>
                  <td>{i.aggregation}</td>
                  <td>{i.weight}%</td>
                  <td>{i.alv ?? "Default"}</td>
                  <td>
                    <PilotButton
                      action={"edit-" + i.id}
                      disabled={state.published}
                      onClick={() => {
                        setIsNew(false);
                        setEditor({ ...i, targets: [...i.targets] });
                      }}
                    >
                      Edit
                    </PilotButton>
                  </td>
                </tr>
              ))}
          </DataTable>
        </Panel>
      ) : (
        <Panel
          title="Rating thresholds"
          actions={
            <PilotButton
              action="edit-rules"
              disabled={state.published}
              onClick={() => setRulesEditor({ ...active })}
            >
              Edit thresholds
            </PilotButton>
          }
        >
          <DataTable
            name="ALV thresholds"
            headers={["Rating", "Higher is better", "Lower is better"]}
          >
            {[
              [
                6,
                "≥ " + (active.exceptional * 100).toFixed(0) + "%",
                "≤ " + ((2 - active.exceptional) * 100).toFixed(0) + "%",
              ],
              [
                5,
                (active.above * 100).toFixed(0) +
                  "% to < " +
                  (active.exceptional * 100).toFixed(0) +
                  "%",
                "Above exceptional, through " +
                  ((2 - active.above) * 100).toFixed(0) +
                  "%",
              ],
              [4, "Target met, below rating 5", "Target met, above rating 5"],
              [3, "Miss within ALV", "Miss within ALV"],
              [2, "Miss beyond ALV", "Miss beyond ALV"],
              [1, "Zero or negative actual", "Unused"],
            ].map((row) => (
              <tr key={row[0]}>
                {row.map((value, i) => (
                  <td key={i}>{value}</td>
                ))}
              </tr>
            ))}
          </DataTable>
          <p>
            Default ALV: {(active.defaultAlv * 100).toFixed(1)}% of annual
            target. Sum indicators receive one quarter of the annual allowance
            per quarter.
          </p>
        </Panel>
      )}
      {editor && (
        <Drawer
          title={isNew ? "Create indicator" : "Edit indicator"}
          onClose={() => setEditor(null)}
        >
          <form
            className="pilot-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (isNew && state.indicators.some((i) => i.id === editor.id)) {
                notify("Indicator ID already exists.", "danger");
                return;
              }
              if (
                await run(
                  "indicator",
                  { type: "indicator", indicator: editor },
                  "Indicator saved.",
                )
              )
                setEditor(null);
            }}
          >
            {(["id", "name", "department", "unit"] as const).map((k) => (
              <Field key={k} label={k === "id" ? "Indicator ID" : k}>
                <input
                  required
                  disabled={k === "id" && !isNew}
                  value={editor[k]}
                  onChange={(e) => patch(k, e.target.value)}
                />
              </Field>
            ))}
            <Field label="Contract">
              <select
                value={editor.contract}
                onChange={(e) =>
                  patch("contract", e.target.value as Indicator["contract"])
                }
              >
                <option>CEO</option>
                <option>BC</option>
                <option>Strategic</option>
              </select>
            </Field>
            <Field label="Section">
              <select
                value={editor.section}
                onChange={(e) => patch("section", e.target.value as Section)}
              >
                {Object.keys(sections).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Aggregation">
              <select
                value={editor.aggregation}
                onChange={(e) =>
                  patch(
                    "aggregation",
                    e.target.value as Indicator["aggregation"],
                  )
                }
              >
                <option>Sum</option>
                <option>Latest</option>
              </select>
            </Field>
            <Field label="Direction">
              <select
                value={editor.direction}
                onChange={(e) =>
                  patch("direction", e.target.value as Indicator["direction"])
                }
              >
                <option>Higher</option>
                <option>Lower</option>
              </select>
            </Field>
            <Field label="Contract weight (%)">
              <input
                type="number"
                min="0"
                max="103"
                step="any"
                required
                value={editor.weight}
                onChange={(e) => patch("weight", Number(e.target.value))}
              />
            </Field>
            <Field label="Annual target">
              <input
                type="number"
                step="any"
                value={editor.annualTarget ?? ""}
                onChange={(e) =>
                  patch(
                    "annualTarget",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
            </Field>
            {editor.targets.map((t, index) => (
              <Field label={"Q" + (index + 1) + " target"} key={index}>
                <input
                  type="number"
                  step="any"
                  value={t ?? ""}
                  onChange={(e) =>
                    patch(
                      "targets",
                      editor.targets.map((v, j) =>
                        index === j
                          ? e.target.value === ""
                            ? null
                            : Number(e.target.value)
                          : v,
                      ),
                    )
                  }
                />
              </Field>
            ))}
            <Field label="Annual ALV (blank uses default)">
              <input
                type="number"
                min="0"
                step="any"
                value={editor.alv ?? ""}
                onChange={(e) =>
                  patch(
                    "alv",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
            </Field>
            <PilotButton action="indicator" primary type="submit">
              Save indicator
            </PilotButton>
          </form>
        </Drawer>
      )}
      {rulesEditor && (
        <Drawer
          title={"Edit " + rulesEditor.label}
          onClose={() => setRulesEditor(null)}
        >
          <form
            className="pilot-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run(
                  "rules",
                  { type: "rules", ruleset: rulesEditor },
                  "Thresholds saved.",
                )
              )
                setRulesEditor(null);
            }}
          >
            {(["above", "exceptional", "defaultAlv"] as const).map((k, i) => (
              <Field
                label={
                  [
                    "Rating 5 threshold (%)",
                    "Rating 6 threshold (%)",
                    "Default ALV (%)",
                  ][i]
                }
                key={k}
              >
                <input
                  required
                  type="number"
                  step="any"
                  min="0"
                  value={+(rulesEditor[k] * 100).toFixed(6)}
                  onChange={(e) =>
                    setRulesEditor({
                      ...rulesEditor,
                      [k]: Number(e.target.value) / 100,
                    })
                  }
                />
              </Field>
            ))}
            <PilotButton action="rules" primary type="submit">
              Save thresholds
            </PilotButton>
          </form>
        </Drawer>
      )}
    </PilotPage>
  );
}

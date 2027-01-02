import type { Period } from "../types";
import { useState } from "react";
import {
  DataTable,
  Panel,
  PilotPage,
  StatusBadge,
  usePilot,
} from "../components";
import { evaluate, scoreText, summarize } from "../utils/scoring";
export function Logs() {
  const { state } = usePilot(),
    [tab, setTab] = useState("Workflow history"),
    [query, setQuery] = useState(""),
    [period, setPeriod] = useState<"All" | Period>("All");
  const tabs = [
    "Workflow history",
    "Ratings_Log",
    "Narrative_Log",
    "Error_Log",
    "Source_Log",
    "Published packs",
    "Workbook parity",
  ];
  const match = (...v: unknown[]) =>
    v.join(" ").toLowerCase().includes(query.toLowerCase());
  const values = state.indicators
    .filter((i) => i.contract !== "Strategic")
    .map((i) => evaluate(state, i, i.contract === "BC" ? "H1" : 3));
  const ratingRows = state.indicators
    .filter((i) => i.contract !== "Strategic")
    .flatMap((i) =>
      (i.contract === "CEO" ? [1, 2, 3, 4] : ["H1", "FY"])
        .filter((p) => period === "All" || p === period)
        .map((p) => ({ ...evaluate(state, i, p as Period), period: p })),
    );
  const ceo = summarize(values.filter((r) => r.indicator.contract === "CEO")),
    bc = summarize(values.filter((r) => r.indicator.contract === "BC"));
  const checks = [
    ["CEO Q3 score", 4.52, ceo.score],
    ["CEO Q3 weight coverage", 31, ceo.coverage],
    ["Board Chair H1 overall", 3.49, bc.score],
    ["Board Chair H1 measured only", 3.79, bc.measuredOnly],
  ];
  return (
    <PilotPage
      title="Workbook & Audit Logs"
      subtitle="Traceable calculations, source records and governance decisions"
    >
      <div className="pilot-tabs">
        {tabs.map((t) => (
          <button
            key={t}
            className="btn btn-secondary"
            aria-pressed={t === tab}
            onClick={() => {
              setTab(t);
              setQuery("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <Panel title={tab}>
        <div className="pilot-controls">
          <label>
            Search register{" "}
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        {tab === "Workflow history" && (
          <DataTable
            name={tab}
            headers={["Entity", "Action", "Actor", "Date / time", "Details"]}
          >
            {[...state.workflow]
              .reverse()
              .filter((e) => match(e.entity, e.action, e.actor, e.detail))
              .map((e) => (
                <tr key={e.id}>
                  <td>{e.entity}</td>
                  <td>{e.action}</td>
                  <td>{e.actor}</td>
                  <td>{e.at.slice(0, 16).replace("T", " ")}</td>
                  <td>{e.detail}</td>
                </tr>
              ))}
          </DataTable>
        )}
        {tab === "Ratings_Log" && (
          <>
            <label>
              Reporting period{" "}
              <select
                value={period}
                onChange={(e) =>
                  setPeriod(
                    e.target.value === "All" ||
                      e.target.value === "H1" ||
                      e.target.value === "FY"
                      ? e.target.value
                      : (Number(e.target.value) as Period),
                  )
                }
              >
                {["All", 1, 2, 3, 4, "H1", "FY"].map((p) => (
                  <option key={p} value={p}>
                    {typeof p === "number" ? "Q" + p : p}
                  </option>
                ))}
              </select>
            </label>
            <DataTable
              name={tab}
              headers={[
                "Indicator",
                "Period",
                "System",
                "Self",
                "Consultant",
                "Agreed",
                "Effective",
                "Variance",
              ]}
            >
              {ratingRows
                .filter((v) =>
                  match(v.indicator.id, v.indicator.name, v.period),
                )
                .map((v) => (
                  <tr key={v.indicator.id + ":" + v.period}>
                    <td>
                      {v.indicator.id} · {v.indicator.name}
                    </td>
                    <td>
                      {typeof v.period === "number" ? "Q" + v.period : v.period}
                    </td>
                    {[
                      v.system,
                      v.self,
                      v.consultant,
                      v.agreed,
                      v.effective,
                      v.variance,
                    ].map((r, i) => (
                      <td key={i}>{r ?? "—"}</td>
                    ))}
                  </tr>
                ))}
            </DataTable>
          </>
        )}
        {tab === "Narrative_Log" && (
          <DataTable
            name={tab}
            headers={["Indicator", "Period", "Rating", "Actor", "Rationale"]}
          >
            {state.narratives
              .filter((e) => match(e.indicatorId, e.rationale, e.actor))
              .map((e, i) => (
                <tr key={i}>
                  <td>{e.indicatorId}</td>
                  <td>{e.period}</td>
                  <td>{e.agreed}</td>
                  <td>{e.actor}</td>
                  <td>{e.rationale}</td>
                </tr>
              ))}
          </DataTable>
        )}
        {tab === "Error_Log" && (
          <DataTable
            name={tab}
            headers={["Indicator", "Quarter", "Actor", "Date / time", "Reason"]}
          >
            {state.errors
              .filter((e) => match(e.indicatorId, e.reason, e.actor))
              .map((e, i) => (
                <tr key={i}>
                  <td>{e.indicatorId}</td>
                  <td>Q{e.quarter}</td>
                  <td>{e.actor}</td>
                  <td>{e.at.slice(0, 16).replace("T", " ")}</td>
                  <td>{e.reason}</td>
                </tr>
              ))}
          </DataTable>
        )}
        {tab === "Source_Log" && (
          <DataTable
            name={tab}
            headers={[
              "Indicator",
              "Document title",
              "Page / section",
              "Period",
              "Request",
            ]}
          >
            {state.sources
              .filter((e) => match(e.indicatorId, e.documentTitle, e.requestId))
              .map((e, i) => (
                <tr key={i}>
                  <td>{e.indicatorId}</td>
                  <td>{e.documentTitle}</td>
                  <td>{e.pageSection}</td>
                  <td>{e.period}</td>
                  <td>{e.requestId ?? "Quarterly return"}</td>
                </tr>
              ))}
          </DataTable>
        )}
        {tab === "Published packs" && (
          <DataTable
            name={tab}
            headers={[
              "Pack",
              "Quarter",
              "Ruleset",
              "CEO score",
              "Board score",
              "Published by",
            ]}
          >
            {state.packs
              .filter((e) => match(e.id, e.actor))
              .map((e) => (
                <tr key={e.id}>
                  <td>{e.id}</td>
                  <td>Q{e.quarter}</td>
                  <td>{e.ruleset}</td>
                  <td>{scoreText(e.ceo)}</td>
                  <td>{scoreText(e.board)}</td>
                  <td>
                    {e.actor} · {e.at.slice(0, 10)}
                  </td>
                </tr>
              ))}
          </DataTable>
        )}
        {tab === "Workbook parity" && (
          <>
            <p>
              Acceptance benchmarks from the supplied design specification.
              Compare current pilot results with the reference; full workbook
              reconciliation requires the original source rows.
            </p>
            <DataTable
              name={tab}
              headers={[
                "Acceptance test",
                "Workbook reference",
                "Pilot result",
                "Difference",
                "Status",
              ]}
            >
              {checks
                .filter((r) => match(r[0]))
                .map(([label, ref, actual]) => {
                  const delta =
                    actual === null ? null : Number(actual) - Number(ref);
                  return (
                    <tr key={String(label)}>
                      <td>{label}</td>
                      <td>{ref}</td>
                      <td>
                        {actual === null
                          ? "Unrated"
                          : Number(actual).toFixed(2)}
                      </td>
                      <td>{delta === null ? "—" : delta.toFixed(2)}</td>
                      <td>
                        <StatusBadge
                          status={
                            delta === null
                              ? "Incomplete"
                              : Math.abs(delta) < 0.005
                                ? "Benchmark matched"
                                : "Benchmark changed"
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
            </DataTable>
          </>
        )}
      </Panel>
    </PilotPage>
  );
}

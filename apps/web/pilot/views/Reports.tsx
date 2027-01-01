import { useState } from "react";
import {
  DataTable,
  MetricCard,
  Panel,
  PilotButton,
  PilotPage,
  StatusBadge,
  usePilot,
} from "../components";
import { evaluate, scoreText, sections, summarize } from "../utils/scoring";
export function BoardReports({ openContext }: { openContext: () => void }) {
  const { state, run } = usePilot();
  const [period, setPeriod] = useState<"H1" | "FY">("H1");
  const rows = state.indicators
    .filter((i) => i.contract === "BC")
    .map((i) => evaluate(state, i, period));
  const total = summarize(rows),
    gaps = rows.filter(
      (r) =>
        r.indicator.name.toLowerCase().includes("survey") &&
        r.comparison.actual === null,
    );
  const audit = state.indicators.find(
    (i) => i.name === "Internal audit cure rate",
  );
  const auditResult = audit && evaluate(state, audit, 3);
  return (
    <PilotPage
      title="Board & Audit Reports"
      subtitle="Board Chair governance, measurement gaps and annexures"
      actions={
        <>
          <PilotButton
            action="PDF"
            onClick={() =>
              void run(
                "PDF",
                { type: "export", format: "PDF" },
                "PDF board pack prepared (simulated).",
              )
            }
          >
            PDF Board Pack
          </PilotButton>
          <PilotButton
            action="XLSX"
            primary
            onClick={() =>
              void run(
                "XLSX",
                { type: "export", format: "XLSX" },
                "Excel annexure prepared (simulated).",
              )
            }
          >
            Excel Annexure
          </PilotButton>
        </>
      }
    >
      <div className="pilot-controls">
        <label>
          Reporting period{" "}
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as "H1" | "FY")}
          >
            <option value="H1">H1 2026</option>
            <option value="FY">FY 2026</option>
          </select>
        </label>
        <span className="pilot-muted">
          {total.count} Board Chair KPIs · {total.total}% contracted weight
          normalized to rated weight
        </span>
      </div>
      <div className="pilot-grid">
        <MetricCard
          label="Overall normalized"
          value={scoreText(total.score)}
          detail={total.coverage.toFixed(1) + "% rated-weight coverage"}
        />
        <MetricCard
          label="Measured KPIs only"
          value={scoreText(total.measuredOnly)}
          detail="Numeric, complete observations"
        />
        <MetricCard
          label="Unmeasured weight"
          value={total.unmeasuredWeight + "%"}
          detail={"Of " + total.total + "% contracted weight"}
        />
        <MetricCard
          label="Missing surveys"
          value={gaps.length}
          detail={
            gaps.reduce((s, r) => s + r.indicator.weight, 0) +
            " percentage points of weight"
          }
        />
      </div>
      <Panel title="Governance sections">
        <div className="pilot-grid">
          {Object.entries(sections).map(([key, name]) => {
            const s = summarize(
              rows.filter((r) => r.indicator.section === key),
            );
            return (
              <MetricCard
                key={key}
                label={key + " · " + name}
                value={scoreText(s.score)}
                detail={
                  s.total +
                  "% contracted · " +
                  s.coverage.toFixed(1) +
                  "% rated"
                }
              />
            );
          })}
        </div>
      </Panel>
      <div className="pilot-grid two">
        <Panel title="Measurement gaps">
          <DataTable
            name="Missing surveys"
            headers={["Survey", "Weight", "Status"]}
          >
            {gaps.map((r) => (
              <tr key={r.indicator.id}>
                <td>{r.indicator.name}</td>
                <td>{r.indicator.weight}%</td>
                <td>
                  <StatusBadge status="Not reported" />
                </td>
              </tr>
            ))}
          </DataTable>
        </Panel>
        <Panel title="Audit & supporting context">
          {auditResult && (
            <>
              <StatusBadge status={auditResult.rag} />
              <h3>Internal audit cure rate</h3>
              <p>
                {auditResult.comparison.actual ?? "—"}% actual against{" "}
                {auditResult.comparison.target ?? "—"}% target (CEO Q3)
              </p>
            </>
          )}
          <h3>Supporting annexure</h3>
          <p>
            Project / CapEx delivery, PRJ-0001, RBM-1 to RBM-4 and Arising
            Matters provide evidence context and carry no contract weight.
          </p>
          <PilotButton action="context" onClick={openContext}>
            Open Activities & Issues
          </PilotButton>
        </Panel>
      </div>
    </PilotPage>
  );
}

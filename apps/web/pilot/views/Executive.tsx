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
import {
  counts,
  evaluate,
  ragLabels,
  scoreText,
  sections,
  summarize,
  type Evaluated,
} from "../utils/scoring";
import type { Period, Quarter, Rating } from "../types";
export function Executive() {
  const { state, run, notify } = usePilot();
  const [contract, setContract] = useState<"CEO" | "BC">("CEO"),
    [selected, setSelected] = useState<string | null>(null),
    [rating, setRating] = useState<Rating>(3),
    [rationale, setRationale] = useState(""),
    [flagged, setFlagged] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [ceoPeriod, setCeoPeriod] = useState<Quarter>(state.cycle.quarter),
    [boardPeriod, setBoardPeriod] = useState<"H1" | "FY">("H1");
  const all = state.indicators.map((i) =>
    evaluate(state, i, i.contract === "BC" ? boardPeriod : ceoPeriod),
  );
  const ceo = summarize(all.filter((r) => r.indicator.contract === "CEO")),
    bc = summarize(all.filter((r) => r.indicator.contract === "BC"));
  const rag = counts(all),
    reported = rag.Achieved + rag["Within ALV"] + rag["Off-track"];
  const rows = all.filter((r) => r.indicator.contract === contract);
  const row = rows.find((r) => r.indicator.id === selected),
    period: Period = contract === "CEO" ? ceoPeriod : boardPeriod;
  const needsReview = (r: Evaluated) =>
    r.variance >= 2 ||
    state.returns.some((q) => q.indicatorId === r.indicator.id && q.flagged);
  const flaggedCount = rows.filter(needsReview).length;
  const benchmarkMatched =
    ceoPeriod === 3 &&
    boardPeriod === "H1" &&
    ceo.score?.toFixed(2) === "4.52" &&
    ceo.coverage.toFixed(0) === "31" &&
    bc.score?.toFixed(2) === "3.49" &&
    bc.measuredOnly?.toFixed(2) === "3.79" &&
    [17, 1, 9, 32, 2, 12].every((n, index) => rag[ragLabels[index]] === n);
  function open(r: Evaluated) {
    setSelected(r.indicator.id);
    setRating(r.agreed ?? r.system ?? 3);
    setRationale("");
  }
  return (
    <PilotPage
      title="Executive Scorecards"
      subtitle="Contract attainment, workbook parity and rating moderation"
      actions={
        <>
          <PilotButton
            action="calculate"
            onClick={() =>
              void run(
                "calculate",
                { type: "calculate" },
                "Pilot scores recalculated.",
              )
            }
          >
            Recalculate
          </PilotButton>
          <PilotButton
            action="publish"
            primary
            disabled={state.published}
            onClick={() => setConfirm(true)}
          >
            Lock & Publish
          </PilotButton>
        </>
      }
    >
      <div className="pilot-controls">
        <label>
          CEO quarter{" "}
          <select
            value={ceoPeriod}
            onChange={(e) => {
              setCeoPeriod(Number(e.target.value) as Quarter);
              setSelected(null);
            }}
          >
            {[1, 2, 3, 4].map((q) => (
              <option key={q} value={q}>
                Q{q} 2026
              </option>
            ))}
          </select>
        </label>
        <label>
          Board period{" "}
          <select
            value={boardPeriod}
            onChange={(e) => {
              setBoardPeriod(e.target.value as "H1" | "FY");
              setSelected(null);
            }}
          >
            <option>H1</option>
            <option>FY</option>
          </select>
        </label>
      </div>
      <div className="pilot-rag">
        {ragLabels.map((label) => (
          <MetricCard
            key={label}
            label={label}
            value={rag[label]}
            detail={<StatusBadge status={label} />}
          />
        ))}
        <MetricCard
          label="On-track rate"
          value={
            reported
              ? ((100 * (rag.Achieved + rag["Within ALV"])) / reported).toFixed(
                  1,
                ) + "%"
              : "—"
          }
          detail="Of reported indicators"
        />
      </div>
      <div className="pilot-grid two">
        <MetricCard
          label={"CEO · Q" + ceoPeriod + " 2026"}
          value={scoreText(ceo.score)}
          detail={
            ceo.count +
            " KPIs · " +
            ceo.total +
            "% contracted · " +
            ceo.coverage.toFixed(1) +
            "% rated weight"
          }
        />
        <MetricCard
          label={"Board Chair · " + boardPeriod + " 2026"}
          value={scoreText(bc.score)}
          detail={
            bc.count +
            " KPIs · " +
            bc.total +
            "% contracted · " +
            bc.coverage.toFixed(1) +
            "% rated weight"
          }
        />
      </div>
      <Panel
        title="Section breakdown"
        subtitle="Weighted score by section, normalized to rated weight"
      >
        <div className="pilot-controls">
          <label>
            Contract{" "}
            <select
              value={contract}
              onChange={(e) => {
                setContract(e.target.value as "CEO" | "BC");
                setSelected(null);
              }}
            >
              <option value="CEO">CEO</option>
              <option value="BC">Board Chair</option>
            </select>
          </label>
          <span className="pilot-muted">
            <StatusBadge
              status={
                ceoPeriod !== 3 || boardPeriod !== "H1"
                  ? "Other reporting period"
                  : benchmarkMatched
                    ? "Benchmark matched"
                    : "Benchmark changed"
              }
            />{" "}
            · Seeded workbook acceptance figures
          </span>
        </div>
        <div className="pilot-bars">
          {Object.entries(sections).map(([key, name]) => {
            const s = summarize(
              rows.filter((r) => r.indicator.section === key),
            );
            return (
              <div key={key}>
                <span>
                  {key} · {name}
                </span>
                <progress max={6} value={s.score ?? 0} />
                <strong>{scoreText(s.score)}</strong>
              </div>
            );
          })}
        </div>
      </Panel>
      <div className="pilot-grid two">
        <Panel
          title="Calculation detail"
          subtitle="Effective ratings weighted by rated contract weight"
        >
          <div className="pilot-grid two">
            <MetricCard
              label="Weighted rating points"
              value={rows
                .reduce(
                  (sum, r) => sum + r.indicator.weight * (r.effective ?? 0),
                  0,
                )
                .toFixed(2)}
              detail="Σ (weight × effective rating)"
            />
            <MetricCard
              label="Rated weight"
              value={summarize(rows).ratedWeight + "%"}
              detail="Normalization denominator"
            />
          </div>
          <h4>Ratings distribution</h4>
          <div className="pilot-distribution">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n}>
                <span>Rating {n}</span>
                <progress
                  max={rows.length}
                  value={rows.filter((r) => r.effective === n).length}
                />
                <b>{rows.filter((r) => r.effective === n).length}</b>
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Contract performance by period"
          subtitle="Available pilot observations only"
        >
          <div className="pilot-bars">
            {(contract === "CEO" ? [1, 2, 3, 4] : ["H1", "FY"]).map((p) => {
              const score = summarize(
                state.indicators
                  .filter((i) => i.contract === contract)
                  .map((i) => evaluate(state, i, p as Period)),
              ).score;
              return (
                <div key={p}>
                  <span>{typeof p === "number" ? "Q" + p : p} 2026</span>
                  <progress max={6} value={score ?? 0} />
                  <strong>{scoreText(score)}</strong>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
      <Panel
        title="Critical alerts & exceptions"
        subtitle="Off-track results and corrective action ownership"
      >
        <DataTable
          name="Exceptions"
          headers={[
            "Indicator / owner",
            "Target",
            "Actual",
            "System",
            "Corrective action",
            "Review",
          ]}
        >
          {all
            .filter((r) => r.rag === "Off-track")
            .map((r) => (
              <tr key={r.indicator.id}>
                <td>
                  {r.indicator.id} · {r.indicator.name}
                  <br />
                  <small>{r.indicator.department}</small>
                </td>
                <td>{r.comparison.target ?? "—"}</td>
                <td>{r.comparison.actual ?? "—"}</td>
                <td>
                  <StatusBadge status={r.rag} /> {r.system ?? "—"}
                </td>
                <td>
                  {state.returns
                    .filter(
                      (q) =>
                        q.indicatorId === r.indicator.id && q.correctiveAction,
                    )
                    .map((q) => q.correctiveAction)
                    .at(-1) || "Corrective action required"}
                </td>
                <td>
                  <PilotButton
                    action={"exception-" + r.indicator.id}
                    disabled={
                      state.published || r.indicator.contract === "Strategic"
                    }
                    onClick={() => {
                      setContract(r.indicator.contract as "CEO" | "BC");
                      open(r);
                    }}
                  >
                    Review
                  </PilotButton>
                </td>
              </tr>
            ))}
        </DataTable>
      </Panel>
      <Panel
        title="Ratings_Log · Moderation"
        subtitle={flaggedCount + " variance flags · Δ ≥ 2"}
        actions={
          <label>
            <input
              type="checkbox"
              checked={flagged}
              onChange={(e) => {
                setFlagged(e.target.checked);
                if (e.target.checked && flaggedCount)
                  notify(flaggedCount + " ratings require review.", "warning");
              }}
            />{" "}
            Flagged only
          </label>
        }
      >
        <DataTable
          name="Moderation ratings"
          headers={[
            "Indicator",
            "Weight",
            "System",
            "Self",
            "Consultant",
            "Agreed",
            "Variance",
            "Action",
          ]}
        >
          {rows
            .filter((r) => !flagged || needsReview(r))
            .map((r) => (
              <tr key={r.indicator.id}>
                <td>
                  <b>{r.indicator.id}</b>
                  <br />
                  {r.indicator.name}
                </td>
                <td>{r.indicator.weight}%</td>
                {[r.system, r.self, r.consultant, r.agreed].map((v, i) => (
                  <td key={i}>{v ?? "—"}</td>
                ))}
                <td>
                  {needsReview(r) ? (
                    <StatusBadge
                      status={
                        r.variance >= 2
                          ? "Δ " +
                            r.variance +
                            (r.agreed !== null ? " · Agreed" : " · Review")
                          : "Δ · Flagged"
                      }
                    />
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <PilotButton
                    action={"open-" + r.indicator.id}
                    disabled={state.published}
                    onClick={() => open(r)}
                  >
                    Moderate
                  </PilotButton>
                </td>
              </tr>
            ))}
        </DataTable>
      </Panel>
      {row && (
        <Drawer
          title="Agreed rating moderation"
          kicker={row.indicator.id}
          onClose={() => setSelected(null)}
        >
          <form
            id="pilot-moderation"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run(
                  "moderate",
                  {
                    type: "moderate",
                    indicatorId: row.indicator.id,
                    period,
                    agreed: rating,
                    rationale,
                  },
                  "Rating and Narrative_Log saved.",
                )
              )
                setSelected(null);
            }}
          >
            <p>
              {row.indicator.name} · System {row.system ?? "—"} · Self{" "}
              {row.self ?? "—"}
            </p>
            <Field label="Agreed Rating">
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value) as Rating)}
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Field>
            <Field label="Narrative_Log rationale">
              <textarea
                required
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
              />
            </Field>
            {state.narratives
              .filter(
                (n) =>
                  n.indicatorId === row.indicator.id && n.period === period,
              )
              .map((n, index) => (
                <p key={index}>
                  <b>Rating {n.agreed}</b> · {n.rationale}{" "}
                  <small>
                    {n.actor} · {n.at}
                  </small>
                </p>
              ))}
            <PilotButton action="moderate" type="submit" primary>
              Save agreed rating
            </PilotButton>
          </form>
        </Drawer>
      )}
      {confirm && (
        <Drawer
          title="Confirm Lock & Publish"
          onClose={() => setConfirm(false)}
        >
          <p>
            Freeze the active mock reporting cycle Q{state.cycle.quarter} and
            its ratings? Board Secretariat sign-off and resolved
            verification/moderation are required.
          </p>
          <PilotButton
            action="publish"
            primary
            onClick={async () => {
              if (
                await run(
                  "publish",
                  { type: "publish" },
                  "Pilot period locked and published.",
                )
              )
                setConfirm(false);
            }}
          >
            Confirm publish
          </PilotButton>
        </Drawer>
      )}
    </PilotPage>
  );
}

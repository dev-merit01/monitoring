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
import type { Period, Rating } from "../types";
export function Executive() {
  const { state, run, notify } = usePilot();
  const [contract, setContract] = useState<"CEO" | "BC">("CEO"),
    [selected, setSelected] = useState<string | null>(null),
    [rating, setRating] = useState<Rating>(3),
    [rationale, setRationale] = useState(""),
    [flagged, setFlagged] = useState(false),
    [confirm, setConfirm] = useState(false);
  const all = state.indicators.map((i) =>
    evaluate(state, i, i.contract === "BC" ? "H1" : 3),
  );
  const ceo = summarize(all.filter((r) => r.indicator.contract === "CEO")),
    bc = summarize(all.filter((r) => r.indicator.contract === "BC"));
  const rag = counts(all),
    reported = rag.Achieved + rag["Within ALV"] + rag["Off-track"];
  const rows = all.filter((r) => r.indicator.contract === contract);
  const row = rows.find((r) => r.indicator.id === selected),
    period: Period = contract === "CEO" ? 3 : "H1";
  const needsReview = (r: Evaluated) =>
    r.variance >= 2 ||
    state.returns.some((q) => q.indicatorId === r.indicator.id && q.flagged);
  const flaggedCount = rows.filter(needsReview).length;
  const benchmarkMatched =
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
          label="CEO · Q3 2026"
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
          label="Board Chair · H1 2026"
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
              <option value="CEO">CEO · Q3</option>
              <option value="BC">Board Chair · H1</option>
            </select>
          </label>
          <span className="pilot-muted">
            <StatusBadge
              status={
                benchmarkMatched ? "Benchmark matched" : "Benchmark changed"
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
          <p>Freeze the mock reporting period and its ratings?</p>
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

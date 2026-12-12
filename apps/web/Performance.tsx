import { useState, type ReactNode } from "react";
import { Decimal } from "decimal.js";
import {
  ArrowRight,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Landmark,
  Scale,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  Badge,
  Button,
  Drawer,
  PageTitle,
  Panel,
  type Tone,
} from "../../packages/ui";
import {
  display,
  percent,
  period,
  type PeriodResult,
  type Summary,
} from "../../packages/rules";
import { type Indicator } from "../../packages/shared/registry";
import { card } from "../../packages/shared/scores";
import { due, latest } from "../../packages/shared/returns";
import { overdue } from "../../packages/shared/board";
import { cutoff } from "../../packages/shared/work";
import { amount } from "./Registry";
import type { Screen } from "./Workspace";
import "./performance.css";

type Window = "Q2" | "YTD";
type Contract = ReturnType<typeof card>;
type Point = { m: Indicator; result: PeriodResult };
const formatDate = (value: string) =>
  new Date(value + "T12:00:00Z").toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "Africa/Harare",
  });
const numberAsText = (m: Indicator, value: string | null) => {
  if (value === null) return "—";
  if (m.unit === "%") return percent(value, 2).replace(/\.00%$/, "%");
  return (m.unit === "USD" ? "USD " : "") + amount(value, m.unit);
};
const sum = (rows: { weight: string }[]) =>
  rows.reduce((n, row) => n.plus(row.weight), new Decimal(0)).toFixed();

function Readout({
  icon: Icon,
  label,
  value,
  detail,
  tone = "info",
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  detail: string;
  tone?: Tone;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={"perf-readout perf-" + tone}
      onClick={onClick}
    >
      <span className="perf-stat-label">
        <Icon size={17} aria-hidden="true" />
        {label}
      </span>
      <strong>
        {value}
        <ChevronRight size={16} aria-hidden="true" />
      </strong>
      <span className="small muted">{detail}</span>
    </button>
  );
}

function Coverage({ summary: s }: { summary: Summary }) {
  const parts = [
    ["Rated", s.ratedWeight, s.coverage],
    ["Measured", s.measuredWeight, s.measuredCoverage],
    ["Verified", s.verifiedWeight, s.verifiedCoverage],
  ] as const;
  return (
    <dl className="perf-coverage">
      {parts.map(([label, weight, fraction]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <span className="perf-meter" aria-hidden="true">
              <span style={{ width: percent(fraction ?? "0", 3) }} />
            </span>
            <span>
              {weight}
              <span className="muted"> / {s.totalWeight}</span>
            </span>
            <span className="sr-only">
              {" "}
              weight points
              {fraction === null
                ? ", no mapped weight"
                : ", " + percent(fraction, 1)}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ContractPanel({
  title,
  scope,
  data,
  open,
}: {
  title: string;
  scope: "Q2" | "H1";
  data: Contract;
  open: () => void;
}) {
  const s = data.summary;
  const discrepancy = !new Decimal(s.totalWeight).eq(100);
  return (
    <Panel className={"perf-contract perf-" + scope}>
      <div className="spread">
        <h2>
          {title} <span className="perf-period">{scope}</span>
        </h2>
        <button
          className="clickable perf-link"
          type="button"
          aria-label={"Details for " + title + " score"}
          onClick={open}
        >
          Details <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="perf-score">
        <div>
          <div className="perf-value">
            {s.score === null ? (
              <strong>Not rated</strong>
            ) : (
              <>
                <strong>{display(s.score)}</strong>
                <span className="muted"> / 6</span>
              </>
            )}
          </div>
          <span className="perf-provisional">Provisional</span>
        </div>
        <Coverage summary={s} />
      </div>
      <div className="spread perf-caption small muted">
        <span>
          <strong>{percent(s.coverage, 1).replace(".0%", "%")}</strong> rated
          coverage
        </span>
        {discrepancy ? (
          <span className="perf-weight">
            <TriangleAlert size={15} aria-hidden="true" />
            {s.totalWeight} mapped · 100 stated
          </span>
        ) : (
          <span>
            Measured only{" "}
            <strong>
              {s.measuredScore === null
                ? "Not rated"
                : display(s.measuredScore)}
            </strong>
          </span>
        )}
      </div>
    </Panel>
  );
}

function ContractDetail({
  title,
  data,
  close,
  go,
}: {
  title: string;
  data: Contract;
  close: () => void;
  go: Screen["go"];
}) {
  const { summary: s, rows } = data;
  const groups = Array.from(new Set(rows.map((r) => r.group)));
  return (
    <Drawer title={title} onClose={close}>
      <Badge tone="info">Provisional score</Badge>
      <p>
        {s.score === null
          ? "No line is rated."
          : display(s.score) +
            " out of 6, calculated over " +
            s.ratedWeight +
            " rated weight points."}{" "}
        The coverage denominator includes all {s.totalWeight} mapped points.
      </p>
      <Coverage summary={s} />
      <div className="small muted">
        Verified weight requires formal sign-off. Evidence assessment alone does
        not count.
      </div>
      <Panel title="Scores by evidence and completeness">
        {(
          [
            ["Measured", s.measuredScore, s.measuredWeight],
            ["Complete", s.completeScore, s.completeWeight],
            ["Formally verified", s.verifiedScore, s.verifiedWeight],
          ] as const
        ).map(([label, score, weight]) => (
          <div className="spread perf-subscore" key={label}>
            <span>
              {label} · {weight} points
            </span>
            <strong>{score === null ? "Not rated" : display(score)}</strong>
          </div>
        ))}
      </Panel>
      {!new Decimal(s.totalWeight).eq(100) && (
        <div className="note">
          The signed lines add to {s.totalWeight} points against 100 stated.
          Each line keeps its own weight.
        </div>
      )}
      <div>
        <h3>Rated weight by section</h3>
        {groups.map((group) => {
          const lines = rows.filter((r) => r.group === group);
          return (
            <div className="spread perf-subscore" key={group}>
              <span>{group}</span>
              <strong>
                {sum(lines.filter((r) => r.selected.rating !== null))} /{" "}
                {sum(lines)}
              </strong>
            </div>
          );
        })}
      </div>
      <Button variant="primary" onClick={() => go("scores")}>
        Open scorecards
        <ArrowRight aria-hidden="true" />
      </Button>
    </Drawer>
  );
}

// The register supplies the milestone. Its allowance occupies the unfavourable side.
// Convert to screen coordinates only after the rules package has determined status.
function Bullet({ m, result: r }: Point) {
  if (!due(m)) return <span className="muted small">Annual survey</span>;
  if (r.stale)
    return <span className="muted small">Stale · Q{r.observedQuarter}</span>;
  if (r.actual === null || r.target === null || !r.complete)
    return <span className="muted small">{r.status}</span>;
  const actual = Number(r.actual),
    target = Number(r.target);
  const end = target + (m.direction === "Lower" ? 1 : -1) * Number(r.alv);
  const max = Math.max(target * 1.32, actual * 1.05, end, 1e-12);
  const x = (n: number) => (100 * Math.max(0, n)) / max;
  const band = Math.min(x(end), x(target));
  return (
    <>
      <span className="sr-only">
        {r.status}. {m.direction} is better. Allowable variance{" "}
        {numberAsText(m, r.alv)}.
      </span>
      <svg
        className="perf-bullet"
        aria-hidden="true"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
      >
        <rect x="0" y="3" width="100" height="14" fill="#edf1f5" />
        <rect
          x={band}
          y="3"
          width={Math.abs(x(end) - x(target))}
          height="14"
          fill="#eab659"
        />
        <rect
          x="0"
          y="6"
          width={x(actual)}
          height="8"
          fill={r.status === "Off-track" ? "#a13723" : "#007c70"}
        />
        <line
          x1={x(target)}
          y1="0"
          x2={x(target)}
          y2="20"
          stroke="#fff"
          strokeWidth="5"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={x(target)}
          y1="0"
          x2={x(target)}
          y2="20"
          stroke="#102438"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </>
  );
}

function IndicatorDetail({
  m,
  result: r,
  scope,
  close,
  screen,
  contracts,
}: Point & {
  scope: Window;
  close: () => void;
  screen: Screen;
  contracts: Contract[];
}) {
  const { state, go } = screen;
  const records = state.returns.filter(
    (row) => row.id === m.id && row.quarter === 2,
  );
  const source = records.find(
    (row) => row.status === "Accepted" && !row.invalidated,
  );
  const links = contracts
    .flatMap((c) => c.rows)
    .filter((row) => row.id === m.id);
  return (
    <Drawer title={m.name} onClose={close}>
      <div className="row">
        <Badge tone="info">{m.id}</Badge>
        <span>
          {m.dept} · {scope === "Q2" ? "Q2 2026" : "YTD through Q2"}
        </span>
      </div>
      <Panel title="Register comparison">
        <div className="perf-subscore spread">
          <span>Actual</span>
          <strong>{numberAsText(m, r.actual)}</strong>
        </div>
        <div className="perf-subscore spread">
          <span>Milestone</span>
          <strong>{numberAsText(m, r.target)}</strong>
        </div>
        <div className="perf-subscore spread">
          <span>Annual target</span>
          <strong>{numberAsText(m, m.annual)}</strong>
        </div>
        <div className="perf-subscore spread">
          <span>Allowable variance</span>
          <strong>{numberAsText(m, r.alv)}</strong>
        </div>
        <p className="small muted">
          {m.direction} is better · {m.aggregation} · {m.frequency}
        </p>
      </Panel>
      {due(m) ? (
        <div className="notice">
          {r.stale ? "Stale observation from Q" + r.observedQuarter : r.status}.{" "}
          {m.alv === null ? "Using the proposed 10% annual allowance. " : ""}
          This comparison uses the register milestone.
        </div>
      ) : (
        <div className="note">
          An annual survey is outside this quarter’s return schedule. A missing
          result stays unmeasured.
        </div>
      )}
      <div>
        <h3>Q2 source</h3>
        <p>{source?.source ?? m.source}</p>
        <p className="small muted">
          {m.claim} · {m.evidence}
        </p>
        {!source && (
          <p className="small muted">
            Quarterly_Return!G{m.row} · original workbook
          </p>
        )}
      </div>
      {links.length > 0 && (
        <div>
          <h3>Contract lines</h3>
          {links.map((row) => (
            <div className="perf-subscore" key={row.key}>
              <strong>
                {row.contract === "BC" ? "Board Chair · H1" : "CEO · Q2"} ·{" "}
                {row.ref} · {row.weight} points
              </strong>
              <div className="small muted">
                Signed annual target {numberAsText(m, row.signed)} ·{" "}
                {row.selected.rating === null
                  ? "Not rated"
                  : row.selected.basis + " " + row.selected.rating}
              </div>
            </div>
          ))}
        </div>
      )}
      <div>
        <h3>Visible Q2 revisions</h3>
        {!records.length && (
          <p className="small muted">No separate revisions to show.</p>
        )}
        {records.map((rec) => (
          <div className="perf-subscore" key={rec.revision}>
            <strong>
              Revision {rec.revision} · {rec.status} · {formatDate(rec.date)}
            </strong>
            <p>{rec.claim}</p>
            <p>Source · {rec.source}</p>
            <p>
              Formal sign-off ·{" "}
              {rec.invalidated
                ? "Superseded " + formatDate(rec.invalidated)
                : rec.formal}{" "}
              · {rec.assessment}
            </p>
            {rec.forecast !== null && (
              <p>Full-year forecast · {numberAsText(m, rec.forecast)}</p>
            )}
            {rec.action && <p>Corrective action · {rec.action}</p>}
          </div>
        ))}
      </div>
      <div className="row">
        {due(m) && (
          <Button variant="primary" onClick={() => go("returns")}>
            Open returns
          </Button>
        )}
        <Button onClick={() => go("registry")}>Indicator register</Button>
      </div>
    </Drawer>
  );
}

export function Results({
  screen,
  plan = false,
}: {
  screen: Screen;
  plan?: boolean;
}) {
  const { state } = screen;
  const [scope, set] = useState<Window>("Q2");
  const [dept, filter] = useState("");
  const [status, choose] = useState("");
  const [id, open] = useState("");
  const measures = state.measures.filter(
    (m) => !plan || m.level.startsWith("SP"),
  );
  const points = measures
    .filter((m) => !dept || m.dept === dept)
    .map((m) => ({ m, result: period({ ...m, period: scope, through: 2 }) }));
  const label = ({ m, result: r }: Point) =>
    !due(m) ? "Annual survey" : r.stale ? "Stale" : r.status;
  const groups = Array.from(new Set(points.map(label)));
  const selected = points.find((p) => p.m.id === id);
  const contracts = [card(state, "CEO", "Q2"), card(state, "BC", "H1")];
  return (
    <Panel>
      <div className="spread">
        <h2>{plan ? "Outputs and outcomes" : "Indicator results"}</h2>
        <div className="row">
          <label>
            Results period{" "}
            <select
              value={scope}
              onChange={(e) => {
                set(e.target.value as Window);
                choose("");
              }}
            >
              <option value="Q2">Q2 2026</option>
              <option value="YTD">YTD through Q2</option>
            </select>
          </label>
          <label>
            Department{" "}
            <select
              value={dept}
              onChange={(e) => {
                filter(e.target.value);
                choose("");
              }}
            >
              <option value="">All visible</option>
              {Array.from(new Set(measures.map((m) => m.dept)))
                .sort()
                .map((d) => (
                  <option key={d}>{d}</option>
                ))}
            </select>
          </label>
        </div>
      </div>
      <div className="row perf-filters">
        {["", ...groups].map((g) => (
          <button
            type="button"
            key={g}
            aria-pressed={status === g}
            onClick={() => choose(g)}
          >
            {g || "All"} · {points.filter((p) => !g || label(p) === g).length}
          </button>
        ))}
      </div>
      <p className="small muted">
        Bars show actual results. The dark line marks the target and gold shows
        the allowable variance. Select an indicator for sources and revisions.
      </p>
      {points
        .filter((p) => !status || label(p) === status)
        .map((p) => {
          const { m, result: r } = p;
          return (
            <button
              className="perf-point"
              key={m.id}
              onClick={() => open(m.id)}
            >
              <span>
                <strong>{m.name}</strong>
                <small>
                  {m.level} · {m.id} · {m.dept}
                </small>
              </span>
              <span>
                {numberAsText(m, r.actual)} / {numberAsText(m, r.target)}
                <small>Actual / target · {m.unit}</small>
              </span>
              <span>
                <Bullet {...p} />
              </span>
              <Badge
                tone={
                  label(p) === "Achieved"
                    ? "good"
                    : label(p) === "Off-track"
                      ? "danger"
                      : "neutral"
                }
              >
                {label(p)}
              </Badge>
            </button>
          );
        })}
      {selected && (
        <IndicatorDetail
          {...selected}
          scope={scope}
          screen={screen}
          contracts={contracts}
          close={() => open("")}
        />
      )}
    </Panel>
  );
}

export default function Performance(x: Screen) {
  const { state: s, go } = x;
  const [detail, open] = useState("");
  const ceo = card(s, "CEO", "Q2"),
    bc = card(s, "BC", "H1");
  const actions = s.matters.flatMap((m) =>
    m.actions.filter((a) => overdue(a, s.date)),
  );
  const current = s.measures.filter(due).map((m) => latest(s, m.id, 2));
  const review = current.filter(
    (r) => r?.status === "Endorsed" || r?.status === "Conflict",
  );
  const missing = current.filter((r) => !r || r.status === "Returned");
  const deadline = cutoff(s, 2);
  const executive = x.actor === "executive";
  const accepted = current.filter(
    (r) => r?.status === "Accepted" && !r.invalidated,
  );
  const high = s.matters.filter(
    (m) => m.risk === "High" && m.actions.some((a) => overdue(a, s.date)),
  ).length;
  return (
    <div className="stack">
      <PageTitle
        title={x.actor === "executive" ? "Performance" : "Reporting cycle"}
        subtitle={"Q2 2026 · Working figures as of " + formatDate(s.date)}
      />
      <div className="grid4">
        {executive ? (
          <>
            <Readout
              icon={ClipboardCheck}
              label="Accepted returns"
              value={accepted.length}
              detail={current.length + " quarterly indicators"}
              onClick={() => go("returns")}
            />
            <Readout
              icon={Clock3}
              label="Verification deadline"
              value={formatDate(cutoff(s, 2, true))}
              detail="Q2 · Reporting calendar"
              onClick={() => go("work")}
            />
          </>
        ) : (
          <>
            <Readout
              icon={ClipboardCheck}
              label="Evidence to review"
              value={review.length}
              detail={
                review.filter((r) => r?.status === "Conflict").length +
                " conflicts"
              }
              onClick={() => go("returns")}
            />
            <Readout
              icon={Clock3}
              label={
                s.date > deadline ? "Overdue returns" : "Returns outstanding"
              }
              value={missing.length}
              detail={"Due " + formatDate(deadline)}
              onClick={() => go("returns")}
              tone="warning"
            />
          </>
        )}
        <Readout
          icon={Landmark}
          label="Open Board matters"
          value={s.matters.filter((m) => m.status !== "Closed").length}
          detail={
            actions.length +
            " overdue actions · " +
            high +
            " high-risk matters overdue"
          }
          onClick={() => go("board")}
          tone={actions.length ? "danger" : "info"}
        />
        <Readout
          icon={Scale}
          label="Awaiting agreement"
          value={
            [...ceo.rows, ...bc.rows].filter(
              (r) => r.eligible && r.ratings.agreed == null,
            ).length
          }
          detail="CEO and Board Chair lines"
          onClick={() => go("scores")}
        />
      </div>
      <div className="cols2">
        <ContractPanel
          title="CEO"
          scope="Q2"
          data={ceo}
          open={() => open("CEO")}
        />
        <ContractPanel
          title="Board Chair"
          scope="H1"
          data={bc}
          open={() => open("Board Chair")}
        />
      </div>
      {detail && (
        <ContractDetail
          title={detail}
          data={detail === "CEO" ? ceo : bc}
          close={() => open("")}
          go={go}
        />
      )}
      <Results screen={x} />
    </div>
  );
}

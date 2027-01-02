import { useState } from "react";
import {
  Drawer,
  Field,
  MetricCard,
  Panel,
  PilotButton,
  PilotPage,
  StatusBadge,
  usePilot,
} from "../components";
import type { Assessment, QuarterlyReturn } from "../types";
const filters = [
  "All Pending",
  "With department head",
  "Under Review",
  "Verified",
  "Qualified",
  "Returned",
] as const;
export function Queue({
  search = "",
  openOperations,
}: {
  search?: string;
  openOperations: () => void;
}) {
  const { state, run } = usePilot();
  const [filter, setFilter] = useState<(typeof filters)[number]>("All Pending"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState(""),
    [draft, setDraft] = useState<QuarterlyReturn | null>(null),
    [verified, setVerified] = useState(false),
    [dialog, setDialog] = useState<
      | "return"
      | "note"
      | "approve"
      | "head-accept"
      | "head-return"
      | "qualify"
      | null
    >(null),
    [reason, setReason] = useState("");
  const key = (r: QuarterlyReturn) => r.indicatorId + ":" + r.quarter;
  const name = (r: QuarterlyReturn) =>
    state.indicators.find((i) => i.id === r.indicatorId)!;
  const pending = state.returns.filter((r) =>
    ["Pending", "Under review"].includes(r.status),
  );
  const rows = state.returns.filter(
    (r) =>
      (filter === "All Pending"
        ? ["Pending", "Under review"].includes(r.status)
        : r.status.toLowerCase() === filter.toLowerCase()) &&
      [r.indicatorId, name(r).name, name(r).department]
        .join(" ")
        .toLowerCase()
        .includes((query || search).toLowerCase()),
  );
  const active = rows.find((r) => key(r) === selected) ?? rows[0],
    r = active && (draft && key(draft) === key(active) ? draft : active),
    i = r && name(r);
  const reviewable =
    !!r && ["Pending", "Under review"].includes(r.status) && !state.published;
  async function review(
    action:
      | "approve"
      | "return"
      | "flag"
      | "note"
      | "head-accept"
      | "head-return"
      | "qualify",
  ) {
    if (!r) return;
    if (action === "head-accept" || action === "head-return") {
      if (
        await run(
          action,
          {
            type: "head-review",
            row: r,
            accept: action === "head-accept",
            reason,
          },
          action === "head-accept"
            ? "Department head signed off · M&E review ready."
            : "Return sent back to department.",
        )
      ) {
        setDialog(null);
        setDraft(null);
        setReason("");
      }
      return;
    }
    if (
      await run(
        action,
        { type: "review", row: r, action, reason },
        action === "return"
          ? "Returned to department · Error_Log updated."
          : action === "note"
            ? "Error_Log recorded."
            : action === "qualify"
              ? "Unmeasured return qualified."
              : action === "flag"
                ? "Flagged for moderation."
                : "Return verified and locked.",
      )
    ) {
      setDialog(null);
      setDraft(null);
      setVerified(false);
      setReason("");
    }
  }
  return (
    <PilotPage
      title="My Action Queue"
      subtitle="Working Day 15 · M&E review and verification"
      actions={
        <PilotButton action="operations" onClick={openOperations}>
          Central Requests
        </PilotButton>
      }
    >
      <div className="pilot-grid">
        <MetricCard
          label="All pending"
          value={pending.length}
          detail="Verification assignments"
        />
        <MetricCard
          label="Under review"
          value={pending.filter((r) => r.status === "Under review").length}
          detail="Evidence assessment"
        />
        <MetricCard
          label="Verified"
          value={state.returns.filter((r) => r.status === "Verified").length}
          detail="Locked returns"
        />
        <MetricCard
          label="Returned"
          value={state.returns.filter((r) => r.status === "Returned").length}
          detail="Department follow-up"
        />
      </div>
      <div className="pilot-queue">
        <Panel title="Verification queue">
          <div className="pilot-tabs">
            {filters.map((f) => (
              <button
                className="btn btn-secondary"
                key={f}
                aria-pressed={f === filter}
                onClick={() => {
                  setFilter(f);
                  setSelected("");
                  setDraft(null);
                  setVerified(false);
                }}
              >
                {f}
              </button>
            ))}
          </div>
          <Field label="Search department / KPI">
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDraft(null);
                setVerified(false);
              }}
            />
          </Field>
          <div className="pilot-queue-list">
            {rows.map((row) => (
              <button
                key={key(row)}
                aria-pressed={active && key(active) === key(row)}
                onClick={() => {
                  setSelected(key(row));
                  setDraft(null);
                  setVerified(row.status === "Verified");
                }}
              >
                <b>
                  {row.indicatorId} · {name(row).name}
                </b>
                <small>
                  {name(row).department} · Q{row.quarter} 2026
                </small>
                <StatusBadge status={row.status} />
              </button>
            ))}
            {!rows.length && <p>No matching returns.</p>}
          </div>
        </Panel>
        <Panel title="Verification workspace">
          {r && i ? (
            <div className="pilot-form">
              <h3>
                {i.name} · Q{r.quarter}
              </h3>
              <div className="pilot-grid two">
                <MetricCard
                  label="Claimed actual"
                  value={r.actual ?? "—"}
                  detail={i.unit}
                />
                <MetricCard
                  label="Target"
                  value={i.targets[r.quarter - 1] ?? "—"}
                  detail={i.unit}
                />
              </div>
              <p>{r.comment || "No performance comment"}</p>
              <p>
                Source_Log · {r.source.documentTitle || "No source"} ·{" "}
                {r.source.pageSection} · {r.source.period}
              </p>
              <Field label="Verified (Y/N)">
                <select
                  disabled={!reviewable}
                  value={r.status === "Verified" || verified ? "Y" : "N"}
                  onChange={(e) => setVerified(e.target.value === "Y")}
                >
                  <option>N</option>
                  <option>Y</option>
                </select>
              </Field>
              <Field label="Evidence assessment">
                <select
                  disabled={!reviewable}
                  value={r.assessment}
                  onChange={(e) =>
                    setDraft({ ...r, assessment: e.target.value as Assessment })
                  }
                >
                  {[
                    "Unverified",
                    "Fully supported",
                    "Partly supported",
                    "Contradicted",
                  ].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </Field>
              <Field label="Reviewer note">
                <textarea
                  disabled={!reviewable}
                  value={r.reviewerNote}
                  onChange={(e) =>
                    setDraft({ ...r, reviewerNote: e.target.value })
                  }
                />
              </Field>
              {r.status === "With department head" && !state.published && (
                <div className="pilot-actions">
                  <PilotButton
                    action="head-accept"
                    primary
                    onClick={() => {
                      setReason("");
                      setDialog("head-accept");
                    }}
                  >
                    Sign off & submit to M&E
                  </PilotButton>
                  <PilotButton
                    action="head-return"
                    onClick={() => {
                      setReason("");
                      setDialog("head-return");
                    }}
                  >
                    Return with query
                  </PilotButton>
                </div>
              )}
              <div className="pilot-actions">
                <PilotButton
                  primary
                  action="approve"
                  disabled={
                    !reviewable ||
                    !verified ||
                    r.actual === null ||
                    r.assessment !== "Fully supported"
                  }
                  onClick={() => setDialog("approve")}
                >
                  Approve & Lock
                </PilotButton>
                {r.actual === null && (
                  <PilotButton
                    action="qualify"
                    disabled={!reviewable}
                    onClick={() => {
                      setReason("");
                      setDialog("qualify");
                    }}
                  >
                    Close as unmeasured
                  </PilotButton>
                )}
                <PilotButton
                  action="return"
                  disabled={!reviewable}
                  onClick={() => {
                    setReason("");
                    setDialog("return");
                  }}
                >
                  Return to Department
                </PilotButton>
                <PilotButton
                  action="flag"
                  disabled={!reviewable}
                  onClick={() => void review("flag")}
                >
                  Flag for Moderation
                </PilotButton>
                <PilotButton
                  action="note"
                  disabled={!reviewable}
                  onClick={() => {
                    setReason("");
                    setDialog("note");
                  }}
                >
                  Log to Error_Log
                </PilotButton>
              </div>
              <h4>Audit trail</h4>
              {state.workflow
                .filter(
                  (e) => e.entity === r.indicatorId && e.quarter === r.quarter,
                )
                .map((e) => (
                  <p key={e.id}>
                    <b>{e.action}</b> · {e.actor} ·{" "}
                    {e.at.slice(0, 16).replace("T", " ")}
                    <br />
                    {e.detail}
                  </p>
                ))}
              <small>
                {
                  state.errors.filter(
                    (e) =>
                      e.indicatorId === r.indicatorId &&
                      e.quarter === r.quarter,
                  ).length
                }{" "}
                Error_Log records
              </small>
              {state.errors
                .filter(
                  (e) =>
                    e.indicatorId === r.indicatorId && e.quarter === r.quarter,
                )
                .map((e, index) => (
                  <p key={index}>
                    {e.reason}{" "}
                    <small>
                      {e.actor} · {e.at}
                    </small>
                  </p>
                ))}
            </div>
          ) : (
            <p>Select a return to begin verification.</p>
          )}
        </Panel>
      </div>
      {dialog && (
        <Drawer
          title={
            dialog === "qualify"
              ? "Qualify unmeasured return"
              : dialog === "head-accept"
                ? "Confirm department head sign-off"
                : dialog === "head-return"
                  ? "Return to department"
                  : dialog === "approve"
                    ? "Confirm verification"
                    : dialog === "return"
                      ? "Return with query"
                      : "Log Error_Log issue"
          }
          onClose={() => setDialog(null)}
        >
          <form
            className="pilot-form"
            onSubmit={(e) => {
              e.preventDefault();
              void review(dialog);
            }}
          >
            {dialog === "approve" || dialog === "head-accept" ? (
              <p>
                {dialog === "head-accept"
                  ? "Forward this return to the M&E verification queue?"
                  : "Approve the evidence and lock the quarterly value?"}
              </p>
            ) : (
              <Field label="Reason (required)">
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
            <PilotButton
              primary
              action={dialog}
              type="submit"
              disabled={
                dialog !== "approve" &&
                dialog !== "head-accept" &&
                !reason.trim()
              }
            >
              Confirm
            </PilotButton>
          </form>
        </Drawer>
      )}
    </PilotPage>
  );
}

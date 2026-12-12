import { useState } from "react";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  Badge,
  Button,
  Empty,
  Field,
  PageTitle,
  Panel,
} from "../../packages/ui";
import { roster } from "../../packages/shared";
import {
  cutoff,
  dayAfter,
  keyOf,
  type Notice,
} from "../../packages/shared/work";
import type { Screen } from "./Workspace";

function dateLabel(value: string) {
  return new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function Work(screen: Screen) {
  const { state, actor, busy, run, go } = screen;
  const { date, work } = state;
  const [mailbox, setMailbox] = useState(false);
  const [to, setTo] = useState("");
  const manager = actor === "manager";
  const overdue = work.tasks.filter((t) => t.due < date).length;
  const holiday = work.holidays.includes("2026-10-05");
  return (
    <div className="stack">
      <PageTitle
        title="My work"
        subtitle={"Harare · " + dateLabel(date) + " · Demo calendar"}
        actions={
          <Button onClick={() => setMailbox(!mailbox)}>
            {mailbox ? "My assignments" : "Test mailbox"}
          </Button>
        }
      />
      {mailbox ? (
        <Mailbox {...screen} />
      ) : (
        <>
          {manager && (
            <div className="cols2">
              <Panel
                title="Q3 reporting cycle"
                actions={
                  <Badge tone={work.open ? "good" : "info"}>
                    {work.open ? "Open" : "Preview"}
                  </Badge>
                }
              >
                <div className="stack">
                  <div className="spread">
                    <span>Department returns</span>
                    <strong>{dateLabel(cutoff(state, 3))}</strong>
                  </div>
                  <div className="spread">
                    <span>Verification</span>
                    <strong>{dateLabel(cutoff(state, 3, true))}</strong>
                  </div>
                  {!work.open ? (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={holiday}
                          disabled={busy || date >= "2026-10-05"}
                          onChange={(e) =>
                            void run(
                              {
                                type: "work",
                                op: "holiday",
                                enabled: e.target.checked,
                              },
                              "Q3 deadlines updated.",
                            )
                          }
                        />{" "}
                        Simulate holiday on 5 October
                      </label>
                      <div className="small">
                        <strong>{work.preview.length} assignments</strong> ·{" "}
                        {[...new Set(work.preview)]
                          .map((id) => roster[id].name)
                          .join(", ")}
                      </div>
                      {work.unassigned > 0 && (
                        <div className="notice">
                          {work.unassigned} assignments need an owner before
                          opening.
                        </div>
                      )}
                      {!busy && (
                        <Button
                          variant="primary"
                          disabled={!work.preview.length || !!work.unassigned}
                          onClick={() =>
                            void run(
                              { type: "work", op: "open" },
                              "Q3 opened. Assignments are ready.",
                            )
                          }
                        >
                          Open Q3
                        </Button>
                      )}
                    </>
                  ) : (
                    <div className="small muted">
                      Calendar locked{holiday ? " · 5 October excluded" : ""}.
                      Track delivery in the test mailbox.
                    </div>
                  )}
                </div>
              </Panel>
              <Panel
                title="Demo clock"
                subtitle="Moving forward runs reminders for each day. This cannot be undone."
              >
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      { type: "work", op: "advance", to },
                      "Demo clock advanced.",
                    ).then((ok) => {
                      if (ok) setTo("");
                    });
                  }}
                >
                  <Field label="Advance to">
                    <input
                      type="date"
                      min={dayAfter(date)}
                      max="2026-12-31"
                      required
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </Field>
                  <Button
                    type="submit"
                    disabled={busy || !to || to <= date || to > "2026-12-31"}
                  >
                    Advance clock
                  </Button>
                </form>
              </Panel>
            </div>
          )}
          <Panel
            title="My assignments"
            subtitle={
              work.tasks.length +
              " open · " +
              overdue +
              " overdue · Earliest deadline first"
            }
          >
            {!work.tasks.length && (
              <Empty
                title="No assignments due"
                detail="New assignments will appear here."
              />
            )}
            {work.tasks.map((t) => (
              <div key={keyOf(t)} className="spread record">
                <div>
                  <strong>{t.title}</strong>
                  <p className="small muted">
                    {t.kind === "board"
                      ? "Board business"
                      : "Department returns"}{" "}
                    · Due {dateLabel(t.due)}
                  </p>
                </div>
                <div className="row">
                  {t.due <= date && (
                    <Badge tone={t.due < date ? "danger" : "warning"}>
                      {t.due < date ? "Overdue" : "Due today"}
                    </Badge>
                  )}
                  <Button onClick={() => go(t.kind)}>
                    {t.kind === "board"
                      ? "Open Board business"
                      : "Open department returns"}
                  </Button>
                </div>
              </div>
            ))}
          </Panel>
        </>
      )}
    </div>
  );
}

function Mailbox({ state, actor, busy, run }: Screen) {
  const { work, date } = state;
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(12);
  const [reply, setReply] = useState<{ key: string; token: string } | null>(
    null,
  );
  const manager = actor === "manager";
  const monitor = manager || actor === "auditor";
  const tasks = new Map(work.tasks.map((t) => [keyOf(t), t.title]));
  const notices = work.mail.filter((n) => !filter || n.status === filter);
  async function prepare(key: string) {
    const token = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
    const hash = bytesToHex(sha256(utf8ToBytes(token)));
    if (
      await run(
        { type: "work", op: "prepare", key, hash },
        "Confirm within five minutes.",
      )
    )
      setReply({ key, token });
  }
  async function finish(key: string, op: "ack" | "revoke" | "respond") {
    const message = {
      ack: "Receipt acknowledged. The task remains open.",
      revoke: "Acknowledgement cancelled.",
      respond: "Response recorded. The task remains open.",
    };
    if (
      await run(
        {
          type: "work",
          op,
          key,
          ...(op === "ack" ? { token: reply?.token } : {}),
        },
        message[op],
      )
    )
      setReply(null);
  }
  function actions(n: Notice) {
    if (n.closed) return null;
    if (manager && n.status === "Failed")
      return (
        <Button
          disabled={busy || work.paused}
          onClick={() => void run({ type: "work", op: "retry", key: n.key })}
        >
          Retry delivery
        </Button>
      );
    if (actor !== n.recipient || n.status !== "Delivered") return null;
    if (reply?.key === n.key)
      return (
        <div className="stack">
          <div className="small">
            Confirm receipt only. This does not approve or complete the task.
          </div>
          <div className="row">
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => void finish(n.key, "ack")}
            >
              Confirm acknowledgement
            </Button>
            <Button
              disabled={busy}
              onClick={() => void finish(n.key, "revoke")}
            >
              Cancel acknowledgement
            </Button>
          </div>
        </div>
      );
    return (
      <div className="row">
        <Button disabled={busy || !!reply} onClick={() => void prepare(n.key)}>
          Prepare acknowledgement
        </Button>
        <Button
          disabled={busy || !!reply}
          onClick={() => void finish(n.key, "respond")}
        >
          Record response
        </Button>
      </div>
    );
  }
  return (
    <div className="stack">
      {monitor && (
        <Panel
          title="Delivery monitor"
          subtitle="Local capture only. No external email is sent."
          actions={
            <Badge tone={work.paused ? "warning" : "good"}>
              {work.paused ? "Paused" : "Active"}
            </Badge>
          }
        >
          <div className="spread">
            <span>
              {work.mail.filter((n) => n.status === "Queued").length} queued ·{" "}
              {work.mail.filter((n) => n.status === "Failed").length} failed
            </span>
            {manager && (
              <div className="row">
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run({
                      type: "work",
                      op: "pause",
                      enabled: !work.paused,
                    })
                  }
                >
                  {work.paused ? "Resume delivery" : "Pause delivery"}
                </Button>
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(
                      { type: "work", op: "replay" },
                      "Dispatch replayed.",
                    )
                  }
                >
                  Replay dispatch
                </Button>
              </div>
            )}
          </div>
        </Panel>
      )}
      <Panel
        title="Test mailbox"
        subtitle={
          notices.length +
          " notices · " +
          (monitor ? "All recipients" : "My notifications")
        }
        actions={
          <Field label="Delivery status">
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setLimit(12);
              }}
            >
              <option value="">All statuses</option>
              {[
                "Queued",
                "Delivered",
                "Acknowledged",
                "Responded",
                "Failed",
                "Cancelled",
              ].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </Field>
        }
      >
        {!notices.length && <Empty title="No matching notices" />}
        {notices.slice(0, limit).map((n) => (
          <article className="record stack" key={n.key}>
            <div className="spread">
              <div>
                <strong>{n.subject}</strong> ·{" "}
                {tasks.get(n.assignment) ??
                  (n.quarter ? "Q" + n.quarter + " return" : "Board business")}
                <p className="small muted">
                  {roster[n.recipient].name} · Due {dateLabel(n.due)}
                </p>
              </div>
              <div className="row">
                <Badge
                  tone={
                    n.status === "Failed"
                      ? "danger"
                      : n.status === "Queued"
                        ? "warning"
                        : "info"
                  }
                >
                  {n.status}
                </Badge>
                {n.closed ? (
                  <Badge>Closed {dateLabel(n.closed)}</Badge>
                ) : n.due < date ? (
                  <Badge tone="danger">Overdue</Badge>
                ) : null}
              </div>
            </div>
            <div className="small muted">
              Scheduled {dateLabel(n.scheduled)} · {n.attempts} attempts
              {n.delivered
                ? " · Delivered " + dateLabel(n.delivered)
                : n.status === "Queued"
                  ? " · Next attempt " + dateLabel(n.next)
                  : ""}
            </div>
            {actions(n)}
          </article>
        ))}
        {limit < notices.length && (
          <Button onClick={() => setLimit(limit + 12)}>
            Show more notices
          </Button>
        )}
      </Panel>
    </div>
  );
}

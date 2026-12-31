import { useState } from "react";
import type { Screen } from "./Workspace";
import { roster } from "../../packages/shared";
import { forums } from "../../packages/shared/governance";
import { canReadMeetingPacks } from "../../modules/matters/meetings";
import { EvidenceLink } from "./Evidence";
import {
  Header,
  Table,
  Badge,
  Select,
  Modal,
  Form,
  useGov,
  name,
  day,
} from "./GovernanceKit";
import LegacyMeetings from "./Meetings";
export default function GovernanceDecisions({ x }: { x: Screen }) {
  const { g, can, run } = useGov(x),
    [query, search] = useState(""),
    [forum, filter] = useState("All Forums"),
    [status, setStatus] = useState("All Statuses"),
    [show, setShow] = useState(x.returnId??""),
    today = day();
  const legacy = x.state.matters.map((m) => ({
    id: m.id,
    title: m.resolution,
    meeting: m.meeting,
    minutes: [m.minute, m.matter ?? m.title, m.expectation]
      .filter(Boolean)
      .join("\n"),
    forum:
      m.origin === "EXCO"
        ? "Executive Management"
        : m.audience === "Finance Committee" ||
            m.audience === "Audit & Risk Committee"
          ? "Finance & Audit Committee"
          : "ZBC Main Board",
    date: m.date,
    owner: m.actions[0]?.owner ?? "",
    due:
      [...m.actions]
        .filter((a) => a.status !== "Closed")
        .map((a) => a.due)
        .sort()[0] ??
      m.actions[0]?.due ??
      "",
    closed: m.status === "Closed",
    by: m.history[0]?.by ?? "",
    link:
      x.state.portfolio?.boardLinks.find((l) => l.matter === m.id)?.project ??
      "",
  }));
  const entries = [...g.decisions, ...legacy].sort((a, b) =>
      b.date.localeCompare(a.date),
    ),
    queue = (d: (typeof legacy)[number]) =>
      x.state.queue?.find((i) => i.id === "governance-" + d.id),
    label = (d: (typeof legacy)[number]) =>
      d.closed || (!g.decisions.find(v=>v.id===d.id)?.additionalOwners?.length && queue(d)?.status === "Completed")
        ? "Implemented"
        : d.due && d.due < today
          ? "Overdue"
          : "In Progress";
  const rows = entries.filter(
    (d) =>
      (forum === "All Forums" || d.forum === forum) &&
      (status === "All Statuses" || label(d) === status) &&
      [d.id, d.title, d.meeting]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const selected = entries.find((d) => d.id === show),
    board = x.state.matters.find((m) => m.id === show),
    links = [
      ...(x.state.portfolio?.projects ?? []),
      ...(x.state.portfolio?.issues ?? []),
    ];
  const link = (id: string) => {
    const r = links.find((r) => r.id === id);
    return r ? (
      <button
        className="gov-link"
        onClick={(e) => {
          e.stopPropagation();
          x.go("budget" in r ? "projects" : "issues", r.id);
        }}
      >
        {id}
      </button>
    ) : (
      id || "—"
    );
  };
  const decision = g.decisions.find((d) => d.id === show);
  const canRecord = canReadMeetingPacks(x.actor) && can("Create/Edit"),
    quarter = entries.filter(
      (d) =>
        d.date >= g.config.year + "-01-01" &&
        d.date <= g.config.year + "-03-31",
    );
  return (
    <section className="gov">
      <Header
        title="Meetings & Decisions"
        subtitle="Board resolutions, executive committee minutes, and tracked action mandates"
      >
        {canRecord && (
          <button className="gov-primary" onClick={() => setShow("new")}>
            + Record Meeting / Decision
          </button>
        )}
      </Header>
      {can("View") ? (
        <>
          <div className="gov-grid">
            {[
              ["Total Resolutions (Q1)", quarter.length],
              [
                "Implemented / Closed",
                entries.filter((d) => label(d) === "Implemented").length,
              ],
              [
                "Open Action Mandates",
                entries.filter((d) => label(d) !== "Implemented").length,
              ],
            ].map(([s, n]) => (
              <article key={s} className="gov-card gov-pad">
                <small>{s}</small>
                <strong className="gov-stat">{n}</strong>
              </article>
            ))}
          </div>
          <div className="gov-tools">
            <label>
              Search
              <input
                type="search"
                placeholder="Search resolutions or meeting titles..."
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <Select
              label="Forum / Committee"
              options={["All Forums", ...forums]}
              value={forum}
              onChange={filter}
            />
            <Select
              label="Resolution Status"
              options={[
                "All Statuses",
                "Implemented",
                "In Progress",
                "Overdue",
              ]}
              value={status}
              onChange={setStatus}
            />
          </div>
          <Table
            title="Resolutions & Decisions"
            headers={[
              "Resolution ID & Date",
              "Meeting Forum",
              "Decision / Directive Summary",
              "Accountable Owner",
              "Due Date",
              "Linked Project / Matter",
              "Status",
            ]}
            empty={!rows.length}
            mobileCards={rows.map((d) => (
              <button
                type="button"
                className="gov-mobile-record gov-decision-record"
                key={d.id}
                onClick={() => setShow(d.id)}
              >
                <span className="gov-mobile-record-top">
                  <span className="gov-code">{d.id}</span>
                  <time dateTime={d.date}>{d.date}</time>
                  <Badge value={label(d)} />
                </span>
                <span className="gov-mobile-context">
                  {d.forum} · {d.meeting}
                </span>
                <span className="gov-mobile-summary">{d.title}</span>
                <span className="gov-mobile-footer">
                  <span>Owner: {name(d.owner) || "Unassigned"}</span>
                  <span>Due: {d.due || "—"}</span>
                </span>
              </button>
            ))}
          >
            {rows.map((d) => (
              <tr
                key={d.id}
                className="gov-click"
                onClick={() => setShow(d.id)}
              >
                <td>
                  <button
                    className="gov-resolution-id"
                    onClick={() => setShow(d.id)}
                  >
                    {d.id}
                  </button>
                  <small>{d.date}</small>
                </td>
                <td>
                  {d.forum}
                  <small>{d.meeting}</small>
                </td>
                <td>{d.title}</td>
                <td>{name(d.owner) || "Unassigned"}</td>
                <td>{d.due || "—"}</td>
                <td>{link(d.link)}</td>
                <td>
                  <Badge value={label(d)} />
                </td>
              </tr>
            ))}
          </Table>
          {canReadMeetingPacks(x.actor) && (
            <details>
              <summary>Meeting minutes &amp; captured snapshots</summary>
              <LegacyMeetings {...x} />
            </details>
          )}
        </>
      ) : (
        <p>Meeting access is restricted.</p>
      )}
      {show === "new" && (
        <Modal title="Record Meeting / Decision" close={() => setShow("")}>
          <Form
            action="Log Decision"
            save={async (fd) => {
              const ok = await run("decision", {
                data: {...Object.fromEntries(fd),additionalOwners:fd.getAll("additionalOwners")},
              });
              if (ok) setShow("");
              return ok;
            }}
          >
            <label>
              Meeting title
              <input name="meeting" required />
            </label>
            <label>
              Forum / Committee
              <select name="forum">
                {forums.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label>
              Meeting date
              <input name="date" type="date" defaultValue={today} required />
            </label>
            <label>
              Decision / directive summary
              <input name="title" required maxLength={250} />
            </label>
            <label>
              Minutes excerpt
              <textarea name="minutes" rows={4} required maxLength={6000} />
            </label>
            <label>
              Accountable owner
              <select name="owner" required>
                {Object.values(roster).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.role}
                  </option>
                ))}
              </select>
            </label>
            <label>Additional required owners
              <select multiple name="additionalOwners">{Object.values(roster).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
            <label>
              Due date
              <input name="due" type="date" required />
            </label>
            <label>
              Linked project / matter
              <select name="link">
                <option value="">None</option>
                {links.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {r.title}
                  </option>
                ))}
              </select>
            </label>
          </Form>
        </Modal>
      )}
      {selected && (
        <Modal title={selected.title} close={() => setShow("")}>
          <small>
            {selected.id} · {selected.date} · {selected.forum}
          </small>
          <Badge value={label(selected)} />
          <h3>Minutes excerpt</h3>
          <p className="gov-minutes">{selected.minutes}</p>
          <p>
            Accountable owner · {name(selected.owner) || "Unassigned"} · Due{" "}
            {selected.due || "unscheduled"}
          </p>
          <h3>Owner evidence</h3>
          {board
            ? board.actions.flatMap((a) =>
                a.history
                  .filter((h) => h.evidence || h.file)
                  .map((h, i) => (
                    <p key={a.id + i}>
                      {name(h.by)} · {h.evidence} <EvidenceLink file={h.file} />
                    </p>
                  )),
              )
            : queue(selected)?.history.map((h, i) => (
                <p key={i}>
                  {name(h.actor)} · {h.note} {h.reference}
                </p>
              ))}
          {decision?.evidence?.map((f, i) => (
            <EvidenceLink file={f} key={i} />
          ))}
          {decision &&
            decision.owner === x.actor &&
            !x.offline &&
            !decision.closed &&
            can("Create/Edit") && (
              <Form
                action="Upload Evidence"
                save={(fd) =>
                  run("decisionEvidence", { id: show, file: fd.get("file") })
                }
              >
                <label>
                  Supporting file
                  <input
                    type="file"
                    name="file"
                    accept=".pdf,.docx,.png,.jpg,.jpeg"
                    required
                  />
                </label>
              </Form>
            )}
          {!decision?.evidence?.length &&
            !board?.actions.some((a) =>
              a.history.some((h) => h.file || h.evidence),
            ) &&
            !queue(selected)?.history.length && <p>No evidence recorded.</p>}
          <div className="gov-actions">
            {board ? (
              <>
                {canRecord &&
                  board.actions.some((a) => a.status !== "Closed") && (
                    <button
                      className="gov-primary"
                      disabled={x.busy}
                      onClick={() => void run("routeBoard", { id: board.id })}
                    >
                      Push to Action Queue
                    </button>
                  )}
                <button
                  onClick={() => {
                    x.go("board");
                    location.hash = "matter=" + encodeURIComponent(board.id);
                  }}
                >
                  Open Board resolution
                </button>
              </>
            ) : (
              can("Create/Edit") &&
              [selected.by, selected.owner, "manager", "admin"].includes(
                x.actor,
              ) &&
              label(selected) !== "Implemented" && (
                <>
                  <button
                    className="gov-primary"
                    disabled={x.busy}
                    onClick={() => void run("close", { id: show })}
                  >
                    Mark Implemented
                  </button>
                  <button
                    disabled={x.busy || decision?.queued || !!queue(selected)}
                    onClick={() => void run("queue", { id: show })}
                  >
                    Push to Action Queue
                  </button>
                </>
              )
            )}
            <button onClick={() => setShow("")}>Close</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

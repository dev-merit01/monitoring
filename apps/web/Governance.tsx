import {Facts, DialogActions} from "../../packages/ui";
import {
  auditCsv,
  auditRecords,
  filteredAudit,
} from "../../packages/shared/audit-report";
import { useEffect, useState } from "react";
import type { Screen } from "./Workspace";
import { reportingPeriods } from "../../packages/shared/performance";
import {
  templates,
  type Pack,
  type Audit,
} from "../../packages/shared/governance";
import { roster } from "../../packages/shared";
import {
  Header,
  Tabs,
  Table,
  Select,
  Form,
  Modal,
  Badge,
  useGov,
  name,
  download,
} from "./GovernanceKit";
import { exportPack } from "./GovernanceExports";
export { Settings } from "./GovernanceSettings";
const tabs = ["Quarterly Board Packs", "Verification & Audit Trail"];
const auditHeaders = [
  "Timestamp",
  "User & Role",
  "Action Performed",
  "Target Entity / Project Code",
  "Verification Notes",
];
export function Reports({ x }: { x: Screen }) {
  const periods = reportingPeriods(x.state);
  const { g, can, run } = useGov(x),
    [tab, setTab] = useState(tabs[0]),
    [custom, setCustom] = useState(false),
    [preview, setPreview] = useState(""),
    [error, fail] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({}),
    [pending, setPending] = useState<{ id: string; format: "pdf" | "xlsx" }>();
  const pack = g.packs.find((p) => p.id === preview);
  async function file(p: Pack, format: "pdf" | "xlsx") {
    try {
      await exportPack(p, format, x.offline);
    } catch {
      fail("The report could not be exported.");
    }
  }
  useEffect(() => {
    const p = pending && g.packs.find((p) => p.id === pending.id);
    if (p && pending) {
      setPending(undefined);
      void file(p, pending.format);
    }
  }, [g.packs, pending]);
  async function generate(
    template: string,
    period: string,
    title: string,
    format?: "pdf" | "xlsx",
  ) {
    if(template===templates[2]){x.go("ceo-performance");return true;}
    const id = crypto.randomUUID();
    if (format && !g.allowed_actions?.includes("generatePack")) {
      const saved = g.packs.find(
        (p) => p.approved && p.template === template && p.period === period,
      );
      if (!saved) return false;
      await file(saved, format);
      return true;
    }
    if (!(await run("pack", { id, title, template, period }))) return false;
    setCustom(false);
    if (format) setPending({ id, format });
    else setPreview(id);
    return true;
  }
  return (
    <section className="gov">
      <Header
        title="Board & Audit Reports"
        subtitle="Standardized quarterly M&E packs, compliance summaries, and verification audit logs"
      >
        {g.allowed_actions?.includes("generatePack") && (
          <button className="gov-primary" onClick={() => setCustom(true)}>
            + Generate Custom Pack
          </button>
        )}
      </Header>
      {can("View") ? (
        <>
          <Tabs
            names={g.allowed_actions?.includes("audit") ? tabs : [tabs[0]]}
            value={tab}
            onChange={setTab}
          />
          {error && <p role="alert">{error}</p>}
          {tab === tabs[0] ? (
            <>
              <div className="gov-grid">
                {templates.map((t, i) => (
                  <article className="gov-card gov-pad" key={t}>
                    <small>Report template</small>
                    <h2>{t}</h2>
                    <p>
                      {
                        [
                          "Projects, KPIs & RAG status",
                          "Escalations & mitigation updates",
                          "CEO, Board Chair & departmental attainment",
                        ][i]
                      }
                    </p>
                    {t === templates[2] ? <button onClick={() => x.go("ceo-performance")}>Open executive scorecards</button> : <>
                    <Select
                      label="Reporting period"
                      options={periods}
                      value={selected[t] ?? periods[0]}
                      onChange={(v) => setSelected({ ...selected, [t]: v })}
                    />
                    <div className="gov-actions">
                      {(["pdf", "xlsx"] as const).map((f) => (
                        <button
                          disabled={
                            x.busy ||
                            (!g.allowed_actions?.includes("generatePack") &&
                              !g.packs.some(
                                (p) =>
                                  p.approved &&
                                  p.template === t &&
                                  p.period === (selected[t] ?? periods[0]),
                              ))
                          }
                          key={f}
                          onClick={() =>
                            void generate(t, selected[t] ?? periods[0], t, f)
                          }
                        >
                          Export {f === "pdf" ? "PDF" : "Excel"}
                        </button>
                      ))}
                    </div>
                    </>}
                  </article>
                ))}
              </div>
              <Table
                title="Generated Reports Archive"
                headers={[
                  "Report Title",
                  "Reporting Period",
                  "Generated By",
                  "Date Generated",
                  "Approval Status",
                  "Actions",
                ]}
                empty={!g.packs.length}
              >
                {g.packs.map((p) => (
                  <tr key={p.id}>
                    <td>{p.title}</td>
                    <td>{p.period}</td>
                    <td>{name(p.by)}</td>
                    <td>{p.at.slice(0, 10)}</td>
                    <td>
                      <Badge value={p.approved ? "Approved" : "Draft"} />
                    </td>
                    <td>
                      <div className="gov-actions">
                        <button onClick={() => void file(p, "pdf")}>
                          Download PDF
                        </button>
                        <button onClick={() => setPreview(p.id)}>
                          Preview
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
              {!!x.state.reporting?.reports.length && (
                <details>
                  <summary>Departmental board snapshots</summary>
                  {x.state.reporting.reports.map((r) => (
                    <section className="gov-card gov-pad" key={r.id}>
                      <h2>
                        {r.period} · {r.id}
                      </h2>
                      {r.rows.map((row) => (
                        <p key={row.id}>
                          {row.department} · {row.title} · {row.results}
                        </p>
                      ))}
                    </section>
                  ))}
                </details>
              )}
            </>
          ) : (
            <AuditTrail x={x} />
          )}
        </>
      ) : (
        <p>Reporting access is restricted.</p>
      )}
      {custom && (
        <Modal title="Generate Custom Pack" close={() => setCustom(false)}>
          <Form
            footerForm="hub-Governance" action="Generate Report"
            save={(fd) =>
              generate(
                String(fd.get("template")),
                String(fd.get("period")),
                String(fd.get("title")),
              )
            }
          >
            <label>
              Report title
              <input required name="title" maxLength={250} />
            </label>
            <label>
              Template
              <select name="template">
                {templates.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Reporting period
              <select name="period">
                {periods.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </Form>
        </Modal>
      )}
      {pack && (
        <Modal title={pack.title} kicker={pack.id+' · Board report'} status={<Badge value={pack.approved?'Approved':'Draft'}/>} close={()=>setPreview('')}>
          <Facts rows={[[ 'Reporting period',pack.period ],['Version',pack.version??1],['Prepared by',name(pack.by)],['Date',pack.at.slice(0,10)]]}/>
          <div className="gov-scroll">
            <table>
              <tbody>
                {pack.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!pack.rows.length && <p>No records in this period.</p>}
          <DialogActions><div className="gov-actions">
            <button onClick={() => void file(pack, "pdf")}>Download PDF</button>
            {!pack.approved &&
              pack.allowed_actions?.includes("approve") &&
              can("Approve Board Packs") && (
                <button className="gov-primary" onClick={() => void run("approve", { id: pack.id })}>
                  Approve Board Pack
                </button>
              )}

          </div></DialogActions>
        </Modal>
      )}
    </section>
  );
}
function ActionBadge({ action }: { action: string }) {
  const value = action.toLowerCase();
  const tone = [
    "resolved",
    "resolve",
    "verified",
    "verify",
    "checkpoint verified",
  ].includes(value)
    ? "success"
    : ["logged", "reported", "issue logged"].includes(value)
      ? "info"
      : "neutral";
  return (
    <span className="gov-action-badge" data-tone={tone}>
      {action}
    </span>
  );
}
function AuditTrail({ x }: { x: Screen }) {
  const [action, setAction] = useState("All actions"),
    [officer, setOfficer] = useState("All officers"),
    [from, start] = useState(""),
    [to, end] = useState("");
  const items = auditRecords(x.state);
  const ids = [...new Set(items.map((e) => e.by))];
  const rows = items
    .filter(
      (e) =>
        (action === "All actions" || action === e.action) &&
        (officer === "All officers" || officer === name(e.by)) &&
        (!from || e.at.slice(0, 10) >= from) &&
        (!to || e.at.slice(0, 10) <= to),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((e) => [
      e.at.replace("T", " ").replace(/\.\d+Z$/, " UTC"),
      name(e.by) +
        " · " +
        (e.actor_role_at_time ?? roster[e.by]?.role ?? "System"),
      e.action,
      e.code,
      e.note,
    ]);
  function csv() {
    const f = {
      action: action === "All actions" ? "" : action,
      officer: ids.find((id) => name(id) === officer) ?? "",
      from,
      to,
    };
    if (!x.offline) {
      window.location.assign("/api/audit.csv?" + new URLSearchParams(f));
      return;
    }
    download(
      auditCsv(filteredAudit(x.state, f)),
      "text/csv;charset=utf-8",
      "ZBC-verification-audit.csv",
    );
  }
  return (
    <>
      <div className="gov-tools">
        <Select
          label="Action Type"
          value={action}
          onChange={setAction}
          options={[
            "All actions",
            ...new Set([
              "Checkpoint Verified",
              "Scorecard Updated",
              "Issue Escalated",
              "Project Modified",
              ...items.map((e) => e.action),
            ]),
          ]}
        />
        <Select
          label="Officer"
          options={["All officers", ...ids.map(name)]}
          value={officer}
          onChange={setOfficer}
        />
        <label>
          From
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => end(e.target.value)}
          />
        </label>
        <button onClick={csv}>Export Audit CSV</button>
      </div>
      <Table
        title="Verification & Audit Trail"
        headers={auditHeaders}
        empty={!rows.length}
        mobileCards={rows.map(([at, user, action, code, note], i) => (
          <article className="gov-mobile-record" key={i}>
            <div className="gov-mobile-record-top">
              <ActionBadge action={action} />
              <time dateTime={at.slice(0, 10)}>{at.slice(0, 10)}</time>
            </div>
            <div className="gov-mobile-summary">
              <span className="gov-code">{code}</span> {note}
            </div>
            <div className="gov-mobile-owner">{user}</div>
          </article>
        ))}
      >
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{j === 2 ? <ActionBadge action={c} /> : c}</td>
            ))}
          </tr>
        ))}
      </Table>
    </>
  );
}

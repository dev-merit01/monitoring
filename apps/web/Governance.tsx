import { useState } from "react";
import { identity, reportsTo, departmentLabel } from "../../packages/shared";
import { canBoard } from "../../modules/matters/board";
import { canConfigure } from "../../modules/matters/config";
import { canReadMeetingPacks } from "../../modules/matters/meetings";
import { canUseReturns } from "../../modules/returns/workflow";
import { participates, canSponsor } from "../../modules/portfolio/workflow";
import Configuration from "./Configuration";
import Organisation from "./Organisation";
import { Segments } from "./Performance";
import type { Screen } from "./Workspace";
export function Settings({ x }: { x: Screen }) {
  const tabs = ["ZBC Directory", "Roles & Permissions", "System Configuration"];
  const [tab, change] = useState(tabs[0]);
  const p = identity(x.actor);
  const access = [
    ["Activities & Issues", participates(x.actor)],
    ["Sponsor eligible projects", canSponsor(x.actor)],
    ["Board register", canBoard(x.actor)],
    ["Meeting packs", canReadMeetingPacks(x.actor)],
    ["Departmental returns", canUseReturns(x.actor)],
    ["System configuration", canConfigure(x.actor)],
  ];
  return (
    <section className="rb">
      <header>
        <div>
          <h1>Settings</h1>
          <p>
            Organisation directory, account permissions and system configuration
          </p>
        </div>
      </header>
      <Segments items={tabs} value={tab} change={change} />
      {tab === tabs[0] ? (
        <Organisation />
      ) : tab === tabs[1] ? (
        <div className="rb-card rb-box">
          <small>Signed-in account</small>
          <h2>{p.name}</h2>
          <p>
            {p.role} · {departmentLabel(p.dept)}
          </p>
          <p>Reports to · {reportsTo(p.id)?.name ?? "Not specified"}</p>
          <dl className="rb-access">
            {access.map(([label, open]) => (
              <div key={String(label)}>
                <dt>{label}</dt>
                <dd>{open ? "Available" : "Restricted"}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : canConfigure(x.actor) ? (
        <Configuration {...x} />
      ) : (
        <div className="rb-card rb-box">
          <h2>System Configuration</h2>
          <p>Configuration changes require a Platform Admin account.</p>
        </div>
      )}
    </section>
  );
}
export function Reports({ x }: { x: Screen }) {
  const reports = x.state.reporting?.reports ?? [];
  return (
    <section className="rb">
      <header>
        <div>
          <h1>Board &amp; Audit Reports</h1>
          <p>Board resolutions and departmental reporting snapshots</p>
        </div>
        {canBoard(x.actor) && (
          <button onClick={() => x.go("board")}>Board register</button>
        )}
      </header>
      <div className="rb-card rb-box">
        <h2>Departmental board reports</h2>
        {reports.length ? (
          reports.map((r) => (
            <details key={r.id}>
              <summary>
                {r.period} · {r.id} · {r.rows.length} verified returns
              </summary>
              {r.rows.map((row) => (
                <p key={row.id}>
                  <b>
                    {row.department} · {row.title}
                  </b>
                  <br />
                  {row.results}
                </p>
              ))}
            </details>
          ))
        ) : (
          <p>No reporting snapshots are available for this account.</p>
        )}
      </div>
    </section>
  );
}

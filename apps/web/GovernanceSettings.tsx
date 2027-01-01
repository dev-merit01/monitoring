import {Facts} from "../../packages/ui";
import {ContractScorecard} from "./ContractScorecard";
import { useEffect, useState } from "react";
import type { Screen } from "./Workspace";
import {
  directory,
  roles,
  rights,
  policy,
  departments,
} from "../../packages/shared/governance";
import {
  Header,
  Table,
  Tabs,
  Badge,
  Form,
  Modal,
  Select,
  useGov,
} from "./GovernanceKit";
import Configuration from "./Configuration";
const tabs = ["ZBC Directory", "Roles & Permissions", "System Configuration"];
const blank = {
  id: "",
  name: "",
  email: "",
  title: "",
  dept: "Executive",
  role: roles[2] as (typeof roles)[number],
  active: true,
};
const group = (d: string) =>
  /ebt|engineering|transmission|technical/i.test(d)
    ? "Engineering"
    : /digital/i.test(d)
      ? "Digital Platforms"
      : /m&e/i.test(d)
        ? "M&E Unit"
        : /corporate/i.test(d)
          ? "Executive"
          : d;
export function Settings({ x }: { x: Screen }) {
  const { g, can, run } = useGov(x),
    manage = can("Manage Settings");
  const [tab, setTab] = useState(tabs[0]),
    [query, search] = useState(""),
    [dept, filter] = useState("All Departments"),
    [editing, edit] = useState<typeof blank>();
  const people = directory(g),
    units = [...new Set([...departments, ...people.map((p) => group(p.dept))])],
    rows = people.filter(
      (p) =>
        (dept === "All Departments" || group(p.dept) === dept) &&
        [p.name, p.email, p.title]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
  const [profile, openProfile] = useState("");
  useEffect(() => {
    openProfile(x.returnId ?? "");
  }, [x.returnId]);
  const staff =
    g.allowed_actions?.includes("directory") &&
    people.find((p) => p.id === profile);
  return (
    <section className="gov">
      <Header
        title="Settings"
        subtitle="Manage ZBC staff directory, role-based permissions, and M&E reporting thresholds"
      />
      {g.allowed_actions?.includes("directory") || manage ? (
        <>
          <Tabs names={tabs} value={tab} onChange={setTab} />
          {tab===tabs[2] && <ContractScorecard mode="settings"/>}
          {tab === tabs[0] ? (
            <>
              <div className="gov-tools">
                <label>
                  Staff search
                  <input
                    type="search"
                    placeholder="Search name, email, or title..."
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <Select
                  label="Department"
                  options={["All Departments", ...units]}
                  value={dept}
                  onChange={filter}
                />
                {manage && (
                  <button
                    className="gov-primary"
                    onClick={() =>
                      edit({ ...blank, id: "staff-" + crypto.randomUUID() })
                    }
                  >
                    + Add Staff Member
                  </button>
                )}
              </div>
              <Table
                title="ZBC Directory"
                headers={[
                  "Full Name & Email",
                  "Job Title",
                  "Department",
                  "System Role",
                  "Status",
                  "Actions",
                ]}
                empty={!rows.length}
              >
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <small>{p.email || "Email unavailable"}</small>
                    </td>
                    <td>{p.title}</td>
                    <td>{group(p.dept)}</td>
                    <td>
                      {p.role}
                      <small>
                        {p.user_id ? "Has Login Account" : "Directory Only"}
                      </small>
                    </td>
                    <td>
                      <Badge value={p.active ? "Active" : "Inactive"} />
                    </td>
                    <td>
                      {manage && p.id !== "admin" && (
                        <button onClick={() => edit(p)}>Edit</button>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            </>
          ) : tab === tabs[1] ? (
            <Table
              title="Governance role permissions"
              headers={["Permission", ...roles]}
            >
              {rights.map((r) => (
                <tr key={r}>
                  <th scope="row">{r}</th>
                  {roles.map((role) => (
                    <td key={role}>
                      <button
                        role="switch"
                        className="gov-switch"
                        aria-label={role + " · " + r}
                        aria-checked={policy(g, role, r)}
                        disabled={!manage || x.busy}
                        onClick={() =>
                          void run("rule", {
                            role,
                            right: r,
                            enabled: !policy(g, role, r),
                          })
                        }
                      >
                        <i />
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </Table>
          ) : (
            <>
              <Form
                disabled={!manage}
                action="Save Configuration"
                save={async (fd) =>
                  manage &&
                  (await run("config", {
                    data: Object.fromEntries(
                      ["on", "risk", "year", "lead"].map((k) => [
                        k,
                        Number(fd.get(k)),
                      ]),
                    ),
                  }))
                }
              >
                <fieldset disabled={!manage}>
                  <section className="gov-card gov-pad">
                    <h2>RAG Health Thresholds</h2>
                    <div className="gov-tools">
                      <label>
                        On Track · minimum (%)
                        <input
                          name="on"
                          type="number"
                          min={1}
                          max={100}
                          defaultValue={g.config.on}
                          required
                        />
                      </label>
                      <label>
                        At Risk · minimum (%)
                        <input
                          name="risk"
                          type="number"
                          min={0}
                          max={99}
                          defaultValue={g.config.risk}
                          required
                        />
                      </label>
                    </div>
                    <p>Off Track falls below the At Risk threshold.</p>
                  </section>
                  <section className="gov-card gov-pad">
                    <h2>Reporting Cycles &amp; Notifications</h2>
                    <div className="gov-tools">
                      <label>
                        Active financial year
                        <input
                          name="year"
                          type="number"
                          min={2000}
                          max={2100}
                          defaultValue={g.config.year}
                          required
                        />
                      </label>
                      <label>
                        Checkpoint reminder lead time (days)
                        <input
                          name="lead"
                          type="number"
                          min={0}
                          max={90}
                          defaultValue={g.config.lead}
                          required
                        />
                      </label>
                    </div>
                  </section>
                </fieldset>
              </Form>
              {x.actor === "admin" && (
                <details>
                  <summary>Board register configuration</summary>
                  <Configuration {...x} />
                </details>
              )}
            </>
          )}
        </>
      ) : (
        <p>Settings access is restricted.</p>
      )}
      {staff && (
        <Modal title={staff.name} kicker={staff.id+' · Staff profile'} status={<Badge value={staff.active?'Active':'Inactive'}/>} close={()=>openProfile('')}>
          <Facts rows={[[ 'Job title',staff.title ],['Department',staff.dept],['Work email',staff.email],['System role',staff.role]]}/>
        </Modal>
      )}
      {editing && (
        <Modal
          title={
            people.some((p) => p.id === editing.id)
              ? "Edit Staff Member"
              : "Add Staff Member"
          }
          close={() => edit(undefined)}
        >
          <Form
            footerForm="hub-GovernanceSettings" action="Save Staff Member"
            save={async (fd) => {
              const ok = await run("staff", {
                data: {
                  ...Object.fromEntries(fd),
                  id: editing.id,
                  active: fd.get("active") === "Active",
                },
              });
              if (ok) edit(undefined);
              return ok;
            }}
          >
            {(["name", "email", "title"] as const).map((k, i) => (
              <label key={k}>
                {["Full name", "Email", "Job title"][i]}
                <input
                  type={k === "email" ? "email" : "text"}
                  name={k}
                  defaultValue={editing[k]}
                  required
                />
              </label>
            ))}
            <label>
              Department
              <select name="dept" defaultValue={editing.dept}>
                {[...new Set([...units, editing.dept])].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label>
              System role
              <select name="role" defaultValue={editing.role}>
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select
                name="active"
                defaultValue={editing.active ? "Active" : "Inactive"}
              >
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </label>
          </Form>
        </Modal>
      )}
    </section>
  );
}

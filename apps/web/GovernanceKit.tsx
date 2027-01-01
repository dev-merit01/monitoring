import { useState, type ReactNode, type FormEvent } from "react";
import { Drawer, DialogActions } from "../../packages/ui";
import type { Screen } from "./Workspace";
import { roster } from "../../packages/shared";
import { allowed, emptyGov } from "../../packages/shared/governance";
import "./governance.css";
export const name = (id: string) => roster[id]?.name ?? id;
export const day = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export function useGov(x: Screen) {
  const g = x.state.governance ?? emptyGov();
  return {
    g,
    can: (r: Parameters<typeof allowed>[2]) => allowed(g, x.actor, r),
    run: (op: string, data: Record<string, unknown>) =>
      x.run({ type: "governance", op, ...data }, "Governance record saved."),
  };
}
export function Header({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <header className="gov-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </header>
  );
}
export function Tabs({
  names,
  value,
  onChange,
}: {
  names: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <nav aria-label="Governance views" className="gov-tabs">
      {names.map((s) => (
        <button key={s} aria-pressed={s === value} onClick={() => onChange(s)}>
          {s}
        </button>
      ))}
    </nav>
  );
}
export function Table({
  title,
  headers,
  children,
  mobileCards,
  empty,
}: {
  title: string;
  headers: string[];
  children: ReactNode;
  mobileCards?: ReactNode;
  empty?: boolean;
}) {
  return (
    <section
      className={
        mobileCards !== undefined
          ? "gov-card gov-responsive-records"
          : "gov-card"
      }
    >
      <h2>{title}</h2>
      <div className="gov-scroll" role="region" aria-label={title} tabIndex={0}>
        <table>
          <thead>
            <tr>
              {headers.map((s) => (
                <th key={s} scope="col">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {empty ? (
              <tr>
                <td colSpan={headers.length}>No matching records.</td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
      {mobileCards !== undefined && (
        <div className="gov-mobile-records">
          {empty ? <p>No matching records.</p> : mobileCards}
        </div>
      )}
    </section>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span className="gov-badge" data-value={value}>
      {value}
    </span>
  );
}
export function Select({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
export function Modal({
  title,
  close, kicker, status,
  children,
}: {
  title: string;
  close: () => void; kicker?:ReactNode; status?:ReactNode;
  children: ReactNode;
}) {
  return (
    <Drawer className="gov-modal" title={title} kicker={kicker} status={status} onClose={close}>
      {children}
    </Drawer>
  );
}
export function Form({
  save,
  action,
  children,
  disabled = false, footerForm,
}: {
  disabled?: boolean; footerForm?:string;
  save: (fd: FormData) => Promise<boolean>;
  action: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      if (!(await save(fd)))
        setError("Could not save. Check the fields and your access.");
    } catch {
      setError("Could not save this record.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form id={footerForm} className="gov-form" onSubmit={submit}>
      {children}
      {error && <p role="alert">{error}</p>}
      {footerForm?<DialogActions><button form={footerForm} className="btn btn-primary" disabled={busy||disabled}>{action}</button></DialogActions>:<button className="gov-primary" disabled={busy||disabled}>{action}</button>}
    </form>
  );
}
export function download(data: BlobPart, type: string, file: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

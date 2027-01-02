"use client";
import {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import {
  Button as HubButton,
  Drawer,
  Panel,
  Badge,
  PageTitle,
  Field,
} from "../../../../packages/ui";
import { seedPilot } from "../data/seed";
import { readPilot, writePilot, resetPilot } from "../data/storage";
import { execute, type Command } from "../services";
import type { Notice, PilotState, Rag } from "../types";
import "./pilot.css";
interface Context {
  state: PilotState;
  busy: string | null;
  notices: Notice[];
  run: (key: string, command: Command, message: string) => Promise<boolean>;
  reset: () => void;
  notify: (text: string, tone?: Notice["tone"]) => void;
}
const PilotContext = createContext<Context | null>(null);
export function PilotProvider({
  actor,
  children,
}: {
  actor: string;
  children: ReactNode;
}) {
  const [state, setState] = useState(seedPilot),
    [busy, setBusy] = useState<string | null>(null),
    [notices, setNotices] = useState<Notice[]>([]),
    [toast, setToast] = useState<Notice | null>(null);
  const storageBlocked = useRef(false);
  const inFlight = useRef(false),
    counter = useRef(0);
  const notify = (text: string, tone: Notice["tone"] = "good") => {
    const n = { id: ++counter.current, text, tone };
    setNotices((old) => [n, ...old].slice(0, 30));
    setToast(n);
  };
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    try {
      setState(readPilot(localStorage));
    } catch {
      storageBlocked.current = true;
      notify(
        "Pilot storage is unavailable or invalid. Changes are session-only until an explicit reset.",
        "warning",
      );
    }
  }, []);
  function reset() {
    if (inFlight.current) return;
    try {
      resetPilot(localStorage);
      storageBlocked.current = false;
    } catch {
      storageBlocked.current = true;
    }
    setState(seedPilot());
    setNotices([]);
    setToast(null);
  }
  async function run(key: string, command: Command, message: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(key);
    try {
      const next = await execute(state, command, actor);
      setState(next);
      try {
        if (storageBlocked.current) throw Error("storage disabled");
        writePilot(localStorage, next);
        notify(message);
      } catch {
        notify(
          message + " Browser storage unavailable; changes are session-only.",
          "warning",
        );
      }
      return true;
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Action failed.",
        "danger",
      );
      return false;
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }
  return (
    <PilotContext.Provider value={{ state, busy, notices, run, notify, reset }}>
      {children}
      {toast && (
        <div
          className="pilot-toast"
          role={toast.tone === "danger" ? "alert" : "status"}
        >
          <Badge tone={toast.tone}>{toast.text}</Badge>
          <HubButton
            variant="quiet"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            ×
          </HubButton>
        </div>
      )}
    </PilotContext.Provider>
  );
}
export function usePilot() {
  const ctx = useContext(PilotContext);
  if (!ctx) throw Error("Pilot workspace missing");
  return ctx;
}
export function PilotButton({
  action,
  children,
  onClick,
  primary = false,
  disabled = false,
  type = "button",
}: {
  action: string;
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const { busy } = usePilot();
  return (
    <HubButton
      type={type}
      variant={primary ? "primary" : "secondary"}
      className="pilot-button"
      aria-busy={busy === action}
      disabled={disabled || busy !== null}
      onClick={onClick}
    >
      <span className="pilot-spinner-slot">
        <span
          className="pilot-spinner"
          aria-hidden
          style={{ visibility: busy === action ? "visible" : "hidden" }}
        />
      </span>
      {children}
    </HubButton>
  );
}
export function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail: ReactNode;
}) {
  return (
    <article className="pilot-metric">
      <small>{label}</small>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}
export function StatusBadge({ status }: { status: Rag | string }) {
  return (
    <Badge
      tone={
        ["Achieved", "Verified", "Matched", "Benchmark matched"].includes(
          status,
        )
          ? "good"
          : ["Off-track", "Returned", "Overdue", "Escalated"].includes(status)
            ? "danger"
            : status.startsWith("Δ") ||
                status === "Benchmark changed" ||
                [
                  "Within ALV",
                  "Pending",
                  "Under review",
                  "Submitted",
                  "With department head",
                  "Incomplete",
                ].includes(status)
              ? "warning"
              : "neutral"
      }
    >
      {status}
    </Badge>
  );
}
export function DataTable({
  name,
  headers,
  children,
}: {
  name: string;
  headers: string[];
  children: ReactNode;
}) {
  const widths = headers.map((h, index) =>
    index === 0
      ? 245
      : h === "Action" || h === "Edit"
        ? 164
        : h === "Source reference"
          ? 206
          : h === "Status" || h === "Variance"
            ? 158
            : [
                  "Performance comment",
                  "Variance explanation",
                  "Corrective action",
                  "Actual",
                ].includes(h)
              ? 174
              : h === "Target / Unit"
                ? 145
                : h === "Department"
                  ? 166
                  : h === "Consultant"
                    ? 100
                    : 104,
  );
  return (
    <div
      className="pilot-table-wrap"
      role="region"
      aria-label={name}
      tabIndex={0}
    >
      <table
        className="pilot-table"
        style={{ minWidth: widths.reduce((sum, w) => sum + w, 0) }}
      >
        <colgroup>
          {widths.map((w, i) => (
            <col key={headers[i]} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function PilotPage({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="pilot-page">
      <PageTitle title={title} subtitle={subtitle} actions={actions} />
      <div className="pilot-context">
        <span>
          Mock pilot data · 2026 · WD10 → WD15 → Moderation → Lock & Publish
        </span>
      </div>
      {children}
    </div>
  );
}
export { Drawer, Panel, Field, HubButton };

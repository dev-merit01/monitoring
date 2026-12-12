import { useRef, useState } from "react";
import { Download } from "lucide-react";
import {
  Badge,
  Button,
  Empty,
  Field,
  PageTitle,
  Panel,
} from "../../packages/ui";
import { canReadDrafts, type Draft } from "../../packages/shared/drafts";
import type { Screen } from "./Workspace";

// Match repeated signed lines one at a time. Reordering rows is not a change.
function unmatched(rows: string[], other: string[]) {
  const counts = new Map<string, number>();
  for (const row of other) counts.set(row, (counts.get(row) ?? 0) + 1);
  return rows.filter((row) => {
    const count = counts.get(row) ?? 0;
    if (!count) return true;
    counts.set(row, count - 1);
    return false;
  });
}

function Comparison({ current, prior }: { current: Draft; prior: Draft }) {
  const titles = new Set(
    [...current.sections, ...prior.sections].map((section) => section.title),
  );
  const changes = Array.from(titles, (title) => {
    const rows = (draft: Draft) =>
      draft.sections.filter((s) => s.title === title).flatMap((s) => s.rows);
    const before = rows(prior),
      after = rows(current);
    return {
      title,
      removed: unmatched(before, after),
      added: unmatched(after, before),
    };
  }).filter((c) => c.added.length || c.removed.length);

  return (
    <Panel
      title={"Changes since version " + prior.version}
      subtitle="A revised line appears once under each version."
    >
      {prior.rule !== current.rule && (
        <p>
          Rating rule changed from {prior.rule} to {current.rule}.
        </p>
      )}
      {!changes.length && <p>No report rows changed.</p>}
      {changes.map(({ title, removed, added }) => (
        <details key={title} className="record">
          <summary>
            <strong>{title}</strong> · {removed.length} removed · {added.length}{" "}
            added
          </summary>
          <div className="cols2">
            {(
              [
                [prior.version, removed],
                [current.version, added],
              ] as const
            ).map(([version, rows]) => (
              <div key={version}>
                <h3>Version {version}</h3>
                {rows.length ? (
                  <ul>
                    {rows.map((row, i) => (
                      <li key={i}>{row}</li>
                    ))}
                  </ul>
                ) : (
                  <p>No changes on this side.</p>
                )}
              </div>
            ))}
          </div>
        </details>
      ))}
    </Panel>
  );
}

export default function Drafts({ actor, state, busy, run }: Screen) {
  const [selected, select] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  if (!canReadDrafts(actor))
    return <Empty title="Draft reports are restricted" />;
  const { drafts } = state;
  const index = Math.max(
    0,
    drafts.findIndex((d) => d.version === selected),
  );
  const draft = drafts[index],
    prior = drafts[index + 1];
  async function freeze() {
    setError(false);
    if (await run({ type: "freeze" }, "Draft frozen.")) select(null);
  }
  async function download(d: Draft) {
    setGenerating(true);
    setError(false);
    try {
      if (
        !(await run(
          { type: "draftAccess", version: d.version },
          "Draft access recorded.",
        ))
      )
        return;
      const { renderDraft } = await import("../../packages/shared/pdf");
      const bytes = await renderDraft(d);
      if (!container.current?.isConnected) return;
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      );
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "Meridian-demo-draft-v" + d.version + ".pdf";
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch {
      setError(true);
    } finally {
      setGenerating(false);
    }
  }
  return (
    <div ref={container} className="stack">
      <PageTitle
        title="Draft reports"
        subtitle="Fictional demonstration · Freezing captures current records for review. It does not approve or publish them."
        actions={
          actor === "manager" && (
            <Button
              variant="primary"
              disabled={busy || generating}
              onClick={() => void freeze()}
            >
              Freeze draft
            </Button>
          )
        }
      />
      {!draft ? (
        <Panel>
          <Empty
            title="No frozen drafts"
            detail="The M&E Manager can freeze the first version after reviewing the reporting cycle."
          />
        </Panel>
      ) : (
        <>
          <Panel
            title={"Version " + draft.version}
            subtitle={"Cutoff " + draft.date + " · Rule " + draft.rule}
            actions={<Badge tone="warning">Draft</Badge>}
          >
            <div className="spread">
              <Field label="Report version">
                <select
                  value={draft.version}
                  disabled={busy || generating}
                  onChange={(e) => {
                    select(Number(e.target.value));
                    setError(false);
                  }}
                >
                  {drafts.map((d) => (
                    <option value={d.version} key={d.version}>
                      Version {d.version} · {d.date}
                    </option>
                  ))}
                </select>
              </Field>
              <Button
                disabled={busy || generating}
                onClick={() => void download(draft)}
              >
                <Download aria-hidden="true" size={16} />
                {generating ? "Preparing PDF…" : "Download draft PDF"}
              </Button>
            </div>
            <p className="muted small">
              Frozen <time dateTime={draft.created}>{draft.created}</time> ·
              Template {draft.template}
            </p>
            {error && (
              <p className="error" role="alert">
                Could not prepare this PDF. Please try again.
              </p>
            )}
          </Panel>
          {prior && (
            <Comparison key={draft.version} current={draft} prior={prior} />
          )}
          <Panel
            title="Report preview"
            subtitle="Expand a section to inspect the frozen records."
          >
            {draft.sections.map((section, i) => (
              <details key={draft.version + "-" + i} className="record">
                <summary>
                  <strong>{section.title}</strong> · {section.rows.length}{" "}
                  {section.rows.length === 1 ? "row" : "rows"}
                </summary>
                {section.rows.length ? (
                  section.rows.map((row, j) => <p key={j}>{row}</p>)
                ) : (
                  <p>No entries in this version.</p>
                )}
              </details>
            ))}
          </Panel>
        </>
      )}
    </div>
  );
}

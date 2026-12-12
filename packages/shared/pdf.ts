import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFPage,
} from "pdf-lib";
import type { Draft } from "./drafts";

const navy = rgb(0.06, 0.14, 0.22),
  teal = rgb(0, 0.43, 0.39),
  muted = rgb(0.32, 0.4, 0.48),
  line = rgb(0.85, 0.89, 0.92),
  white = rgb(1, 1, 1);
const pad = 44,
  right = 551,
  bottom = 68;
const symbols: Record<string, string> = {
  "→": "->",
  "←": "<-",
  "≤": "<=",
  "≥": ">=",
  "≠": "!=",
  "−": "-",
  "✓": "Yes",
  "≈": "~",
};

// Keep this renderer independent of the clock, session and live register.
export async function renderDraft(d: Draft): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  const clean = (s: string) =>
    Array.from(s.normalize("NFC").replace(/\s+/gu, " "), (c) =>
      supported.has(c.codePointAt(0)!) ? c : (symbols[c] ?? "?"),
    )
      .join("")
      .trim();
  const version = "Draft v" + d.version;
  doc.setTitle("Meridian | Performance review | " + version);
  doc.setAuthor("Demo Broadcasting Corporation");
  doc.setSubject("Demonstration only · Cutoff " + d.date + " · " + d.rule);
  if (
    /(Z|[+-]\d\d:\d\d)$/.test(d.created) &&
    Number.isFinite(Date.parse(d.created))
  ) {
    doc.setCreationDate(new Date(d.created));
    doc.setModificationDate(new Date(d.created));
  }
  function text(
    p: PDFPage,
    s: string,
    x: number,
    y: number,
    size = 10,
    color = navy,
    font = regular,
    max = right - x,
  ) {
    const value = clean(s);
    p.drawText(value, {
      x,
      y,
      font,
      color,
      size: Math.min(size, max / Math.max(1, font.widthOfTextAtSize(value, 1))),
    });
  }
  function rule(p: PDFPage, y: number) {
    p.drawLine({
      start: { x: pad, y },
      end: { x: right, y },
      thickness: 0.7,
      color: line,
    });
  }
  function page() {
    const p = doc.addPage([595, 842]);
    p.drawText("DRAFT", {
      x: 102,
      y: 271,
      font: bold,
      size: 116,
      color: navy,
      rotate: degrees(34),
      opacity: 0.045,
    });
    text(p, "MERIDIAN   /   MONITORING & EVALUATION", pad, 798, 10, teal, bold);
    text(p, "DEMO    /    DRAFT V" + d.version, 449, 798, 10, navy, bold);
    rule(p, 783);
    return p;
  }
  // Measure each fragment before drawing. Evidence references may contain no spaces.
  function wrap(row: string) {
    const lines: string[] = [];
    let rest = clean(row);
    while (rest.length) {
      let n = 1,
        hi = Math.min(rest.length, 220);
      while (n < hi) {
        const mid = Math.ceil((n + hi) / 2);
        if (
          regular.widthOfTextAtSize(rest.slice(0, mid), 10.5) >
          right - pad - 30
        )
          hi = mid - 1;
        else n = mid;
      }
      if (n < rest.length)
        n = rest.lastIndexOf(" ", n) > 0 ? rest.lastIndexOf(" ", n) : n;
      lines.push(rest.slice(0, n));
      rest = rest.slice(n).trimStart();
    }
    return lines.length ? lines : ["—"];
  }
  const covers = Array.from(
    { length: Math.max(1, Math.ceil(d.sections.length / 14)) },
    page,
  );
  const first = covers[0];
  first.drawRectangle({
    x: pad,
    y: 610,
    width: right - pad,
    height: 144,
    color: navy,
  });
  first.drawRectangle({ x: pad, y: 610, width: 5, height: 144, color: teal });
  text(first, "DEMO BROADCASTING CORPORATION", 68, 719, 10, white, bold);
  text(first, "Performance review", 68, 670, 32, white, bold);
  text(
    first,
    "Provisional figures for discussion only. Publication is disabled.",
    68,
    637,
    12,
    white,
  );
  for (const [i, [label, value]] of [
    ["Snapshot", version],
    ["Cutoff", d.date],
    ["Generated", d.created],
    ["Proposed rule", d.rule],
  ].entries()) {
    const x = pad + (i % 2) * 258,
      y = 579 - Math.floor(i / 2) * 47;
    text(first, label, x, y, 10, muted);
    text(first, value, x, y - 17, 12, navy, bold, 242);
  }
  for (const cover of covers) {
    text(cover, "Contents", pad, 464, 16, navy, bold);
    text(cover, "Page", 525, 465, 10, muted);
    rule(cover, 452);
  }
  let p = first,
    y = 0;
  for (const [i, section] of d.sections.entries()) {
    const num = String(i + 1).padStart(2, "0");
    function heading(continued = false) {
      if (y < bottom + 77 || continued) {
        p = page();
        y = 749;
      }
      text(p, num, pad, y, 13, teal, bold);
      text(
        p,
        section.title + (continued ? " (continued)" : ""),
        pad + 30,
        y,
        16,
        navy,
        bold,
      );
      y -= 26;
    }
    heading();
    const cover = covers[Math.floor(i / 14)],
      cy = 431 - (i % 14) * 26;
    text(cover, num, pad, cy, 10, teal, bold);
    text(cover, section.title, pad + 30, cy, 11, navy, regular, 441);
    text(cover, String(doc.getPageCount()), 529, cy, 10, navy, bold);
    rule(cover, cy - 9);
    const rows = section.rows.length
      ? section.rows
      : ["No entries in this snapshot."];
    for (const [j, row] of rows.entries()) {
      const lines = wrap(row);
      if (j > 0 && y < bottom + Math.min(lines.length - 1, 6) * 15)
        heading(true);
      text(p, String(j + 1), pad, y, 9, muted, bold, 24);
      for (const value of lines) {
        if (y < bottom) heading(true);
        text(p, value, pad + 30, y, 10.5);
        y -= 15;
      }
      rule(p, y + 4);
      y -= 12;
    }
    y -= 12;
  }
  for (const [index, sheet] of doc.getPages().entries()) {
    rule(sheet, 47);
    text(
      sheet,
      "Demonstration only   /   " +
        version +
        "   /   Cutoff " +
        d.date +
        "   /   Template " +
        d.template,
      pad,
      28,
      9,
      muted,
      regular,
      440,
    );
    text(sheet, index + 1 + " / " + doc.getPageCount(), 501, 28, 9, navy, bold);
  }
  return doc.save();
}

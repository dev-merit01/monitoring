import type { Pack } from "../../packages/shared/governance";
import { download, name } from "./GovernanceKit";
export async function exportPack(p: Pack, format: "pdf" | "xlsx") {
  const title = [
    p.title,
    p.period,
    name(p.by),
    p.at.slice(0, 10),
    p.approved ? "Approved" : "Draft",
  ];
  let bytes: Uint8Array;
  if (format === "xlsx") {
    const { workbook } = await import("../../modules/matters/meeting-exports");
    bytes = workbook(
      [["Zimbabwe Broadcasting Corporation"], title, [], ...p.rows],
      "Board pack",
    );
  } else {
    const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
    const pdf = await PDFDocument.create(),
      font = await pdf.embedFont(StandardFonts.Helvetica);
    const chars = new Set(font.getCharacterSet());
    let page = pdf.addPage([595.28,841.89]),
      y = 780;
    function line(input: string, size: number) {
      const cleaned = Array.from(input.replace(/\s+/g, " "), (c) =>
        chars.has(c.codePointAt(0)!) ? c : "?",
      ).join("");
      let text = "";
      function flush() {
        if (y < 48) {
          page = pdf.addPage([595.28,841.89]);
          y = 780;
        }
        page.drawText(text, {
          x: 40,
          y,
          font,
          size,
          color: rgb(0.12, 0.17, 0.23),
        });
        y -= size + 5;
        text = "";
      }
      for (const c of cleaned) {
        if (font.widthOfTextAtSize(text + c, size) > 510) flush();
        text += c;
      }
      flush();
    }
    pdf.setTitle(p.title);
    line("ZIMBABWE BROADCASTING CORPORATION", 10);
    line(p.title, 18);
    line(title.slice(1).join("  |  "), 10);
    y -= 15;
    for (const row of p.rows) {
      line(row.join("   |   "), 10);
      y -= 6;
    }
    if (!p.rows.length) line("No records in this reporting period.", 10);
    bytes = await pdf.save();
  }
  download(
    new Uint8Array(bytes),
    format === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    p.title.replace(/[^a-z0-9 -]/gi, "") + " - " + p.period + "." + format,
  );
}

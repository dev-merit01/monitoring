import type { Pack } from "../../packages/shared/governance";
import { download } from "./GovernanceKit";
export async function exportPack(
  p: Pack,
  format: "pdf" | "xlsx",
  offline: boolean,
) {
  let bytes: ArrayBuffer;
  if (offline) {
    const { renderPack } = await import("../../packages/shared/pack-export");
    bytes = new Uint8Array(await renderPack(p, format)).buffer;
  } else {
    const response = await fetch(
      "/api/packs/" + encodeURIComponent(p.id) + "/" + format,
      { cache: "no-store" },
    );
    if (!response.ok) throw Error("Pack unavailable.");
    bytes = await response.arrayBuffer();
  }
  download(
    bytes,
    format === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    p.title.replace(/[^a-z0-9 -]/gi, "") +
      " - " +
      p.period +
      " v" +
      (p.version ?? 1) +
      "." +
      format,
  );
}

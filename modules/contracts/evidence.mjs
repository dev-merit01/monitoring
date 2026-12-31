import { demand } from "./service.mjs";
const maxBytes = 8 * 1024 * 1024;
export async function readContractSubmission(request) {
  demand(
    request.headers.get("content-type")?.startsWith("multipart/form-data;"),
    "Choose a file",
    415,
  );
  const reader = request.body?.getReader(),
    chunks = [];
  let size = 0;
  if (reader)
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes + 32768) {
        await reader.cancel();
        demand(false, "Maximum upload size is 8 MB", 413);
      }
      chunks.push(value);
    }
  const form = await new Response(new Blob(chunks), {
    headers: { "content-type": request.headers.get("content-type") },
  }).formData();
  const body = JSON.parse(String(form.get("command"))),
    file = form.get("file");
  demand(
    body?.op === "submit" &&
      file &&
      typeof file !== "string" &&
      file.size > 0 &&
      file.size <= maxBytes &&
      file.name.length <= 180 &&
      !/[/\\\x00-\x1f]/.test(file.name) &&
      /\.(pdf|xlsx|docx|jpe?g|png)$/i.test(file.name),
    "Choose a supported evidence file",
  );
  return { body, file };
}

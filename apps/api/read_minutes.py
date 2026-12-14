"""Read a bounded PDF, Word Open XML, or legacy Word file from stdin."""
import io
import json
import os
import resource
import subprocess
import sys
import tempfile
import zipfile
from xml.etree import ElementTree as ET

MAX_TEXT = 120000
resource.setrlimit(resource.RLIMIT_AS, (384 << 20, 384 << 20))
resource.setrlimit(resource.RLIMIT_CPU, (12, 13))
resource.setrlimit(resource.RLIMIT_FSIZE, (2 << 20, 2 << 20))


def docx_text(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        part = archive.getinfo("word/document.xml")
        if part.file_size > 8 << 20:
            raise ValueError("Word document is too large to review.")
        xml = archive.read(part)
    if b"<!DOCTYPE" in xml.upper():
        raise ValueError("Unsupported Word document.")
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    root = ET.fromstring(xml)
    paragraphs = lambda node: " ".join(t.text or "" for t in node.iter(ns + "t")).strip()
    lines = []
    for block in root.iterfind(".//" + ns + "body/*"):
        if block.tag == ns + "p":
            lines.append("".join(t.text or "" for t in block.iter(ns + "t")))
        elif block.tag == ns + "tbl":
            rows = [[paragraphs(cell) for cell in row.findall(ns + "tc")]
                    for row in block.findall(ns + "tr")]
            if not rows:
                continue
            headers = rows[0]
            labelled = any(h.strip().lower() in ("resolution", "decision") for h in headers)
            for row in rows[1:] if labelled else rows:
                lines.extend([h + ": " + v for h, v in zip(headers, row) if v] if labelled else row)
    return "\n".join(lines)



def extract(data, ext):
    if not 0 < len(data) <= 8 << 20:
        raise ValueError("Choose a file of up to 8 MB.")
    if ext == "docx":
        return docx_text(data)
    if ext == "pdf" and data.startswith(b"%PDF-"):
        tool = ["pdftotext", "-layout", "-enc", "UTF-8"]
    elif ext == "doc" and data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):
        tool = ["antiword"]
    else:
        raise ValueError("File contents do not match the selected format.")
    with tempfile.TemporaryDirectory() as folder:
        src, out = os.path.join(folder, "minutes." + ext), os.path.join(folder, "text")
        with open(src, "wb") as file:
            file.write(data)
        with open(out, "wb") as file:
            subprocess.run(tool + [src] + (["-"] if ext == "pdf" else []),
                           stdout=file, stderr=subprocess.DEVNULL, check=True, timeout=12)
        with open(out, encoding="utf-8", errors="replace") as file:
            return file.read(MAX_TEXT + 1)


try:
    text = extract(sys.stdin.buffer.read((8 << 20) + 1), sys.argv[1]).strip()
    if len(text) < 2:
        raise ValueError("No readable text found. For scanned PDFs, upload a searchable PDF after OCR.")
    if len(text) > MAX_TEXT:
        raise ValueError("Split these minutes into sections under 120,000 characters.")
    print(json.dumps({"text": text.replace("\x00", "")}))
except (OSError, KeyError, RuntimeError, ValueError, ET.ParseError, zipfile.BadZipFile, subprocess.SubprocessError) as exc:
    print(json.dumps({"error": str(exc) if type(exc) is ValueError else "Could not read these minutes. Use an unlocked PDF or a valid Word document."}))

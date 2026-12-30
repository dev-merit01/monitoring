import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { zipSync, strToU8 } from 'fflate'
import type { MeetingPack } from './meetings'

export async function meetingPdf(pack: MeetingPack) {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const supported = new Set(regular.getCharacterSet())
  const printable = (input: string) =>
    Array.from(input.normalize('NFC').replace(/\s+/gu, ' '), (c) =>
      supported.has(c.codePointAt(0)!) ? c : '?',
    ).join('')
  const stamp = new Date(pack.captured + 'T12:00:00Z')
  doc.setAuthor('Demo Broadcasting Corporation')
  doc.setTitle(pack.name + ' · v' + pack.version)
  doc.setCreationDate(stamp)
  doc.setModificationDate(stamp)
  const ink = rgb(0.12, 0.2, 0.24),
    accent = rgb(0.02, 0.38, 0.36),
    muted = rgb(0.31, 0.37, 0.4)
  let page = doc.addPage([595, 842]),
    y = 785
  function footer() {
    page.drawText(
      'Fictional demonstration   |   ' +
        pack.captured +
        '   |   ' +
        doc.getPageCount(),
      { x: 40, y: 25, size: 9, font: regular, color: muted },
    )
  }
  function write(input: string, style: 'title' | 'heading' | 'body' = 'body') {
    const font = style === 'body' ? regular : bold,
      size = style === 'title' ? 19 : style === 'heading' ? 12 : 10
    const chars = Array.from(printable(input))
    let line = ''
    const flush = () => {
      if (y < 55) {
        footer()
        page = doc.addPage([595, 842])
        y = 786
      }
      page.drawText(line.trim(), {
        x: 40,
        y,
        size,
        font,
        color: style === 'title' ? accent : ink,
      })
      y -= size + 5
      line = ''
    }
    for (const ch of chars) {
      if (font.widthOfTextAtSize(line + ch, size) > 510) {
        const i = line.lastIndexOf(' ')
        if (i > 0) {
          const tail = line.slice(i + 1)
          line = line.slice(0, i)
          flush()
          line = tail
        } else flush()
      }
      line += ch
    }
    if (line) flush()
  }
  write(pack.register + ' · Meeting record', 'title')
  write(pack.name + ' · ' + pack.date, 'heading')
  write(
    'Audience ' +
      pack.audience +
      ' | Snapshot v' +
      pack.version +
      ' | Captured ' +
      pack.captured +
      ' by ' +
      pack.by,
  )
  const fields = (row: string[], indices: number[]) => {
    for (const i of indices) if (row[i]) write(pack.headers[i] + ' · ' + row[i])
  }
  let ref = ''
  for (const row of pack.rows) {
    if (row[0] !== ref) {
      ref = row[0]
      y -= 9
      write(row[0] + ' · ' + row[1], 'heading')
      fields(row, [2, 3, 4, 5, 6, 7, 18])
    }
    y -= 4
    write(row[8], 'heading')
    fields(row, [9, 10, 11, 12, 13, 14, 15, 16, 17])
  }
  footer()
  return doc.save()
}
const esc = (v: string) =>
  v
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function meetingExcel(pack: MeetingPack) {
  // Every value is inline text. Formula-like user input remains display text.
  const rows = [
    ['Demo Broadcasting Corporation', pack.register, pack.name],
    ['Meeting date', pack.date, 'Audience', pack.audience],
    [
      'Snapshot',
      String(pack.version),
      'Captured',
      pack.captured,
      'By',
      pack.by,
    ],
    [],
    pack.headers,
    ...pack.rows,
  ]
  return workbook(rows,'Meeting record')
}
export function workbook(rows:string[][],sheetName:string) {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rels = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const types =
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const typeBase =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const sheet = rows
    .map(
      (row, r) =>
        '<row r="' +
        (r + 1) +
        '">' +
        row
          .map(
            (s, c) =>
              '<c r="' +
              String.fromCharCode(65 + c) +
              (r + 1) +
              '" t="inlineStr"><is><t xml:space="preserve">' +
              esc(s) +
              '</t></is></c>',
          )
          .join('') +
        '</row>',
    )
    .join('')
  const files = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      typeBase +
      'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' +
      typeBase +
      'worksheet+xml"/></Types>',
    '_rels/.rels':
      '<Relationships xmlns="' +
      rels +
      '"><Relationship Id="rId1" Type="' +
      types +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':
      '<workbook xmlns="' +
      main +
      '" xmlns:r="' +
      types +
      '"><sheets><sheet name="'+esc(sheetName)+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships xmlns="' +
      rels +
      '"><Relationship Id="rId1" Type="' +
      types +
      '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':
      '<worksheet xmlns="' +
      main +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="19" width="28" customWidth="1"/></cols><sheetData>' +
      sheet +
      '</sheetData><autoFilter ref="A5:S' +
      rows.length +
      '"/></worksheet>',
  }
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([k, v]) => [
        k,
        strToU8('<?xml version="1.0" encoding="UTF-8"?>' + v),
      ]),
    ),
    { level: 6, mtime: new Date(2000, 0, 1) },
  )
}

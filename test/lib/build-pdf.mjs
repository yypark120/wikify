// Minimal PDF writer for tests: text in the standard Helvetica fonts, optional JPEG page image.
export function buildPdf(pagesSpec) {
  const objs = [];
  const addObj = (body) => { objs.push(body); return objs.length; };
  const catalogId = addObj(''); // 1
  const pagesId = addObj(''); // 2
  const fontRegId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 3
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'); // 4
  const pageIds = [];
  for (const spec of pagesSpec) {
    const xobjs = [];
    if (spec.image) {
      const imgId = addObj([`<< /Type /XObject /Subtype /Image /Width ${spec.image.w} /Height ${spec.image.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${spec.image.buf.length} >>\nstream\n`, spec.image.buf, '\nendstream']);
      xobjs.push(`/Im0 ${imgId} 0 R`);
    }
    const stream = spec.stream;
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const xobjDict = xobjs.length ? ` /XObject << ${xobjs.join(' ')} >>` : '';
    const pageId = addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegId} 0 R /F2 ${fontBoldId} 0 R >>${xobjDict} >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }
  objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = [];
  const offsets = [];
  let len = 0;
  const push = (v) => { const b = typeof v === 'string' ? Buffer.from(v, 'latin1') : v; chunks.push(b); len += b.length; };
  push('%PDF-1.4\n');
  for (let i = 0; i < objs.length; i++) {
    offsets.push(len);
    push(`${i + 1} 0 obj\n`);
    const body = objs[i];
    if (typeof body === 'string') push(body);
    else body.forEach(push);
    push('\nendobj\n');
  }
  const xref = len;
  push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) push(String(off).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Uint8Array(Buffer.concat(chunks));
}
export const pdfEsc = (s) => s.replace(/[()\\]/g, (c) => '\\' + c);
export const pdfText = (x, y, size, font, str) => `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEsc(str)}) Tj ET\n`;

// PDF layout — A3 sheet with the fold-out CAD drawing and Awicon title block,
// then a design report page and the SLD. Uses jsPDF + svg2pdf.js (vector) + jspdf-autotable.
import { summary, checksRows, chasingRows, deviceRows } from "./report.js";

const f0 = v => Math.round(v).toLocaleString("en-IN");
// jsPDF core fonts are WinAnsi — swap the few symbols they can't print.
const pdfText = s => String(s).replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/→/g, "->").replace(/[^\x20-\x7E°×–²·§±]/g, "");

async function placeSvg(doc, svgString, x, y, w, h) {
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-99999px;top:0;width:1200px";
  holder.innerHTML = svgString;
  document.body.appendChild(holder);
  const el = holder.querySelector("svg");
  const vb = el.viewBox.baseVal;
  const s = Math.min(w / vb.width, h / vb.height);
  const dw = vb.width * s, dh = vb.height * s;
  const ox = x + (w - dw) / 2, oy = y + (h - dh) / 2;
  try {
    if (typeof doc.svg !== "function") throw new Error("svg2pdf not loaded");
    el.setAttribute("width", dw); el.setAttribute("height", dh);
    await doc.svg(el, { x: ox, y: oy, width: dw, height: dh });
  } catch (err) {
    // Fallback: raster at ~250 dpi
    console.warn("Vector SVG failed, using raster:", err);
    const px = 250 / 25.4;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgString], { type: "image/svg+xml" }));
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement("canvas"); c.width = dw * px; c.height = dh * px;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", ox, oy, dw, dh);
    URL.revokeObjectURL(url);
  } finally { holder.remove(); }
}

function titleBlock(doc, tb, design, project, sheetTitle, sheetNo) {
  const p = project.project;
  doc.setDrawColor(30); doc.setLineWidth(0.4); doc.rect(tb.x, tb.y, tb.w, tb.h);
  const cells = [];
  let cx = tb.x + 4, cy = tb.y + 6;
  if (project.logoDataUrl) {
    try { doc.addImage(project.logoDataUrl, tb.x + 4, tb.y + 3, 38, 14, undefined, "FAST"); } catch { /* ignore bad logo */ }
  } else {
    doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(20); doc.text("AWICON", cx, cy + 6);
  }
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(30);
  doc.text("Awicon Technologies LLP", tb.x + 46, cy + 2);
  doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(90);
  doc.text("Home automation · Home cinema · Security · Networks", tb.x + 46, cy + 6.5);
  const rows = [
    ["Project", p.name], ["Client", p.client], ["Site", p.site],
    ["Drawing", sheetTitle], ["Drawing no.", `${p.drawingNo}-${sheetNo}`], ["Revision", p.revision],
    ["Date", p.date], ["Scale", "NTS – fit to sheet (dims in mm)"], ["Floor level", p.floorLevel], ["Designed by", p.designer],
  ];
  const s = summary(design);
  const key = [
    ["Audio layout", project.audioLayout],
    ["Screen", `${f0(design.screen.width)} × ${f0(design.screen.height)} (${design.screen.diagIn.toFixed(0)}")`],
    ["Viewing angle", `${design.screen.actual.toFixed(1)}° ${project.screen.standard}`],
    ["Projector throw", `${f0(design.projector.throw)} mm`],
    ["Checks", `${s.pass} pass · ${s.warn} warn · ${s.fail} fail`],
  ];
  const portrait = tb.w > tb.h;
  const colW = portrait ? (tb.w - 8) / 3 : tb.w - 8;
  let y = tb.y + 20;
  const put = (list, x0, y0) => {
    let yy = y0;
    for (const [k, v] of list) {
      doc.setFontSize(6.5); doc.setTextColor(120); doc.text(pdfText(k.toUpperCase()), x0, yy);
      doc.setFontSize(8.5); doc.setTextColor(25); doc.text(pdfText(v || "–"), x0, yy + 3.6, { maxWidth: colW - 4 });
      yy += 8.2;
    }
    return yy;
  };
  if (portrait) {
    put(rows.slice(0, 5), tb.x + 4, y); put(rows.slice(5), tb.x + 4 + colW, y); put(key, tb.x + 4 + 2 * colW, y);
  } else {
    y = put(rows, tb.x + 4, y) + 2; put(key, tb.x + 4, y);
  }
  void cells;
}

export async function makePDF({ design, project, cadSvg, sldSvg, aspect }) {
  const { jsPDF } = window.jspdf;
  const portrait = aspect < 1;
  const doc = new jsPDF({ orientation: portrait ? "portrait" : "landscape", unit: "mm", format: "a3" });
  const PW = portrait ? 297 : 420, PH = portrait ? 420 : 297, M = 10;
  const frame = () => { doc.setDrawColor(30); doc.setLineWidth(0.6); doc.rect(M, M, PW - 2 * M, PH - 2 * M); };

  // Sheet 1 — CAD layout
  frame();
  const tb = portrait ? { x: M, y: PH - M - 62, w: PW - 2 * M, h: 62 } : { x: PW - M - 92, y: M, w: 92, h: PH - 2 * M };
  const dr = portrait ? { x: M + 4, y: M + 4, w: PW - 2 * M - 8, h: PH - 2 * M - 62 - 8 } : { x: M + 4, y: M + 4, w: PW - 2 * M - 92 - 8, h: PH - 2 * M - 8 };
  await placeSvg(doc, cadSvg, dr.x, dr.y, dr.w, dr.h);
  titleBlock(doc, tb, design, project, "Home cinema layout – plan & elevations", "01");

  // Sheet 2 — design report
  doc.addPage("a3", portrait ? "portrait" : "landscape"); frame();
  doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(20);
  doc.text(pdfText(`Design report – ${project.project.name}`), M + 6, M + 12);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90);
  doc.text(pdfText(`${project.project.client} · ${project.project.site} · ${project.project.drawingNo}-02 ${project.project.revision} · ${project.project.date}`), M + 6, M + 18);
  const tbl = (head, body, startY, title) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(30); doc.text(title, M + 6, startY);
    doc.autoTable({ head: [head.map(pdfText)], body: body.map(r => r.map(pdfText)), startY: startY + 3, margin: { left: M + 6, right: M + 6 },
      styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: [31, 111, 92] },
      didParseCell: d => { if (d.section === "body" && head[d.column.index] === "Status") {
        const v = d.cell.raw; d.cell.styles.textColor = v === "PASS" ? [31, 130, 60] : v === "FAIL" ? [200, 40, 40] : v === "WARN" ? [190, 120, 0] : [90, 90, 90]; d.cell.styles.fontStyle = "bold"; } } });
    return doc.lastAutoTable.finalY + 10;
  };
  const cr = checksRows(design);
  let y = tbl(cr[0], cr.slice(1), M + 30, "Compliance checks (CEDIA RP22 · THX / SMPTE · Dolby)");
  if (design.warnings.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text("Site warnings", M + 6, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(150, 40, 40);
    y += 5;
    for (const w of design.warnings) { const lines = doc.splitTextToSize(pdfText("• " + w), PW - 2 * M - 12); doc.text(lines, M + 6, y); y += lines.length * 4 + 1; }
    doc.setTextColor(30); y += 6;
  }
  const ch = chasingRows(design);
  y = tbl(ch[0], ch.slice(1), y, "Chasing schedule (for civil contractor)");
  const dv = deviceRows(design, project);
  tbl(dv[0], dv.slice(1), y, "Device & finishes list (D-Tools import)");

  // Sheet 3 — SLD
  doc.addPage("a3", "landscape"); doc.setDrawColor(30); doc.setLineWidth(0.6); doc.rect(M, M, 400, 277);
  await placeSvg(doc, sldSvg, M + 4, M + 4, 392, 269);

  return doc.output("blob");
}

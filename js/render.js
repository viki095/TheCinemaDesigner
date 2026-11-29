// Renderers for the CAD primitive list: SVG (screen + PDF) and DXF (AutoCAD / QCAD / LibreCAD / D-Tools).
import { LAYERS, bounds } from "./cad.js";

const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// paperWidthMm: the width the drawing will occupy on paper; line weights scale to it.
export function toSVG(P, { paperWidthMm = 380, margin = 600 } = {}) {
  const b = bounds(P);
  const x0 = b.x0 - margin, y0 = -(b.y1 + margin), w = b.x1 - b.x0 + 2 * margin, h = b.y1 - b.y0 + 2 * margin;
  const k = w / paperWidthMm; // sheet mm per paper mm
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="100%" style="background:#fff" font-family="Helvetica, Arial, sans-serif">`];
  const st = (layer) => {
    const L = LAYERS[layer] || LAYERS.TEXT;
    return `stroke="${L.svg}" stroke-width="${(L.lw * k).toFixed(1)}" fill="none"${L.dash ? ` stroke-dasharray="${(2.5 * k).toFixed(0)} ${(1.5 * k).toFixed(0)}"` : ""}`;
  };
  for (const e of P) {
    if (e.t === "line") out.push(`<line x1="${e.a[0].toFixed(1)}" y1="${(-e.a[1]).toFixed(1)}" x2="${e.b[0].toFixed(1)}" y2="${(-e.b[1]).toFixed(1)}" ${st(e.layer)}/>`);
    else if (e.t === "poly") out.push(`<${e.closed ? "polygon" : "polyline"} points="${e.pts.map(p => `${p[0].toFixed(1)},${(-p[1]).toFixed(1)}`).join(" ")}" ${st(e.layer)}/>`);
    else if (e.t === "circle") out.push(`<circle cx="${e.c[0].toFixed(1)}" cy="${(-e.c[1]).toFixed(1)}" r="${e.r}" ${st(e.layer)}/>`);
    else if (e.t === "text") {
      const L = LAYERS[e.layer] || LAYERS.TEXT;
      const anchor = e.anchor === "start" ? "start" : e.anchor === "end" ? "end" : "middle";
      const x = e.p[0].toFixed(1), y = (-e.p[1]).toFixed(1);
      const rot = e.rot ? ` transform="rotate(${-e.rot} ${x} ${y})"` : "";
      out.push(`<text x="${x}" y="${y}" font-size="${e.h}" fill="${L.svg}" text-anchor="${anchor}" dominant-baseline="middle"${rot}>${esc(e.s)}</text>`);
    }
  }
  out.push("</svg>");
  return out.join("\n");
}

const dxfText = s => s.replace(/°/g, "%%d").replace(/×/g, "x").replace(/[–—]/g, "-").replace(/[^\x20-\x7E%]/g, "");

export function toDXF(P) {
  const b = bounds(P);
  const o = [];
  const g = (code, val) => o.push(String(code), String(val));
  g(0, "SECTION"); g(2, "HEADER");
  g(9, "$ACADVER"); g(1, "AC1009");
  g(9, "$INSUNITS"); g(70, 4);
  g(9, "$MEASUREMENT"); g(70, 1);
  g(9, "$EXTMIN"); g(10, b.x0); g(20, b.y0); g(30, 0);
  g(9, "$EXTMAX"); g(10, b.x1); g(20, b.y1); g(30, 0);
  g(9, "$LTSCALE"); g(40, 50);
  g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "TABLES");
  g(0, "TABLE"); g(2, "LTYPE"); g(70, 2);
  g(0, "LTYPE"); g(2, "CONTINUOUS"); g(70, 0); g(3, "Solid line"); g(72, 65); g(73, 0); g(40, 0);
  g(0, "LTYPE"); g(2, "DASHED"); g(70, 0); g(3, "__ __ __"); g(72, 65); g(73, 2); g(40, 0.75); g(49, 0.5); g(49, -0.25);
  g(0, "ENDTAB");
  const names = Object.keys(LAYERS);
  g(0, "TABLE"); g(2, "LAYER"); g(70, names.length + 1);
  g(0, "LAYER"); g(2, "0"); g(70, 0); g(62, 7); g(6, "CONTINUOUS");
  for (const n of names) { g(0, "LAYER"); g(2, n); g(70, 0); g(62, LAYERS[n].aci); g(6, LAYERS[n].dash ? "DASHED" : "CONTINUOUS"); }
  g(0, "ENDTAB");
  g(0, "TABLE"); g(2, "STYLE"); g(70, 1);
  g(0, "STYLE"); g(2, "STANDARD"); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 100); g(3, "txt"); g(4, "");
  g(0, "ENDTAB");
  g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "ENTITIES");
  const n = v => +v.toFixed(2);
  for (const e of P) {
    if (e.t === "line") { g(0, "LINE"); g(8, e.layer); g(10, n(e.a[0])); g(20, n(e.a[1])); g(30, 0); g(11, n(e.b[0])); g(21, n(e.b[1])); g(31, 0); }
    else if (e.t === "circle") { g(0, "CIRCLE"); g(8, e.layer); g(10, n(e.c[0])); g(20, n(e.c[1])); g(30, 0); g(40, e.r); }
    else if (e.t === "poly") {
      g(0, "POLYLINE"); g(8, e.layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, e.closed ? 1 : 0);
      for (const p of e.pts) { g(0, "VERTEX"); g(8, e.layer); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); }
      g(0, "SEQEND"); g(8, e.layer);
    } else if (e.t === "text") {
      const h = e.anchor === "start" ? 0 : e.anchor === "end" ? 2 : 1;
      g(0, "TEXT"); g(8, e.layer); g(10, n(e.p[0])); g(20, n(e.p[1])); g(30, 0); g(40, e.h); g(1, dxfText(e.s));
      if (e.rot) g(50, n(e.rot));
      g(72, h); g(11, n(e.p[0])); g(21, n(e.p[1])); g(31, 0); g(73, 2);
    }
  }
  g(0, "ENDSEC"); g(0, "EOF");
  return o.join("\r\n");
}

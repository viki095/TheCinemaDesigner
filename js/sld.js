// SLD creator — single-line (signal flow) diagram as SVG. Visio opens SVG directly
// (File > Open, or Insert > Pictures), and it can be dropped onto a D-Tools Visio page.
import { parseLayout } from "./specs.js";

export function buildSLD(design, project) {
  const spk = design.speakers;
  const beds = spk.filter(s => s.kind === "bed"), hts = spk.filter(s => s.kind === "height"), subs = spk.filter(s => s.kind === "sub");
  const ch = beds.length + hts.length;
  const lay = parseLayout(project.audioLayout);
  const W = 1400, rowH = 34;
  const spkRows = [...beds, ...hts];
  const H = Math.max(720, 160 + spkRows.length * rowH + subs.length * rowH + 120);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff" font-family="Helvetica, Arial, sans-serif" font-size="13">`,
    `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#333" stroke-width="1.4"/></marker></defs>`];
  const box = (x, y, w, h, title, sub, color = "#1f6f5c") => {
    o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fff" stroke="${color}" stroke-width="1.6"/>`);
    o.push(`<text x="${x + w / 2}" y="${y + (sub ? h / 2 - 8 : h / 2)}" text-anchor="middle" dominant-baseline="middle" font-weight="700" fill="#1f1f1f">${title}</text>`);
    if (sub) o.push(`<text x="${x + w / 2}" y="${y + h / 2 + 11}" text-anchor="middle" dominant-baseline="middle" fill="#555" font-size="11">${sub}</text>`);
  };
  const wire = (pts, label, color = "#333", dash = false) => {
    o.push(`<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="${color}" stroke-width="1.3"${dash ? ' stroke-dasharray="6 4"' : ""} marker-end="url(#ah)"/>`);
    if (label) { const [a, b] = [pts[0], pts[1]]; o.push(`<text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 7}" text-anchor="middle" fill="${color}" font-size="10.5">${label}</text>`); }
  };
  o.push(`<text x="30" y="36" font-size="20" font-weight="700" fill="#1f1f1f">Single-line diagram – ${project.project.name}</text>`);
  o.push(`<text x="30" y="58" fill="#555">${project.audioLayout} immersive system · ${ch} amplified channels + ${subs.length} subwoofer(s) · ${project.project.drawingNo}-SLD ${project.project.revision}</text>`);

  // Sources
  const srcs = ["Media server", "Streaming player", "Blu-ray / disc player", "Gaming console"];
  srcs.forEach((s, i) => { box(30, 100 + i * 80, 190, 52, s, "HDMI out", "#555"); });
  // Processor
  const px = 330, py = 160, pw = 230, ph = 140;
  box(px, py, pw, ph, "Immersive AV processor", `${lay.beds}.${lay.subs}.${lay.heights} · ${ch + subs.length} outputs`, "#3c3489");
  srcs.forEach((_, i) => wire([[220, 126 + i * 80], [px, py + 25 + i * 30]], i === 0 ? "HDMI 2.1" : ""));
  // Projector
  box(px, 420, pw, 56, "Projector", project.projector.model || "4K laser", "#0a9fc0");
  wire([[px + pw / 2, py + ph], [px + pw / 2, 420]], "HDMI 2.1 (fibre)");
  // Amplifier
  const ax = 650, ay = 160, aw = 210, ah = 140;
  box(ax, ay, aw, ah, "Multichannel amplifier", `${ch} ch`, "#c44536");
  wire([[px + pw, py + 70], [ax, ay + 70]], "XLR × " + ch);
  // Speakers list
  const sx = 960;
  o.push(`<text x="${sx}" y="96" font-weight="700" fill="#1f1f1f">Loudspeakers</text>`);
  spkRows.forEach((s, i) => {
    const y = 110 + i * rowH;
    o.push(`<rect x="${sx}" y="${y}" width="360" height="${rowH - 8}" rx="4" fill="#f6f6f4" stroke="${s.kind === "height" ? "#2346d4" : "#2346d4"}" stroke-width="1"${s.kind === "height" ? ' stroke-dasharray="4 3"' : ""}/>`);
    o.push(`<text x="${sx + 10}" y="${y + (rowH - 8) / 2}" dominant-baseline="middle" fill="#1f1f1f">${s.id} – ${s.name}</text>`);
    o.push(`<text x="${sx + 350}" y="${y + (rowH - 8) / 2}" dominant-baseline="middle" text-anchor="end" fill="#777" font-size="11">${s.kind === "height" ? "16/2 ceiling" : "14/2"}</text>`);
    o.push(`<polyline points="${ax + aw},${ay + 20 + (i / Math.max(1, spkRows.length - 1)) * (ah - 40)} ${sx - 40},${y + (rowH - 8) / 2} ${sx},${y + (rowH - 8) / 2}" fill="none" stroke="#2346d4" stroke-width="0.9" marker-end="url(#ah)"/>`);
  });
  const sy = 110 + spkRows.length * rowH + 20;
  o.push(`<text x="${sx}" y="${sy - 6}" font-weight="700" fill="#1f1f1f">Subwoofers</text>`);
  subs.forEach((s, i) => {
    const y = sy + 4 + i * rowH;
    o.push(`<rect x="${sx}" y="${y}" width="360" height="${rowH - 8}" rx="4" fill="#f6f6f4" stroke="#b5179e" stroke-width="1"/>`);
    o.push(`<text x="${sx + 10}" y="${y + (rowH - 8) / 2}" dominant-baseline="middle" fill="#1f1f1f">${s.id} – ${s.name} (powered)</text>`);
    o.push(`<polyline points="${px + pw - 30},${py + ph} ${px + pw - 30},${py + ph + 40} ${sx - 60},${py + ph + 40} ${sx - 60},${y + (rowH - 8) / 2} ${sx},${y + (rowH - 8) / 2}" fill="none" stroke="#b5179e" stroke-width="0.9" marker-end="url(#ah)"/>`);
  });
  o.push(`<text x="${ax + aw / 2}" y="${py + ph + 34}" text-anchor="middle" fill="#b5179e" font-size="10.5">Sub out (XLR)</text>`);
  // Control + network
  const cy = H - 140;
  box(30, cy, 190, 52, "Network switch", "Cat6 / PoE", "#555");
  box(330, cy, 230, 52, "Control system", "Control4 / Savant", "#1f6f5c");
  box(650, cy, 210, 52, "Lighting control", `${project.catalogues?.lights?.starCeiling ? "Star ceiling · " : ""}${project.catalogues?.lights?.wallLights || 0} wall lights`, "#c99700");
  wire([[220, cy + 26], [330, cy + 26]], "LAN", "#555");
  wire([[560, cy + 26], [650, cy + 26]], "IP / RS-485", "#1f6f5c", true);
  o.push(`<polyline points="${px + 20},${cy} ${px + 20},${cy - 30} 290,${cy - 30} 290,${py + ph - 8} ${px},${py + ph - 8}" fill="none" stroke="#1f6f5c" stroke-width="1.3" stroke-dasharray="6 4" marker-end="url(#ah)"/>`);
  o.push(`<text x="296" y="${cy - 40}" fill="#1f6f5c" font-size="10.5">IP control</text>`);
  o.push(`<text x="30" y="${H - 24}" fill="#777" font-size="11">Generated by TheCinemaDesigner-AwiconTech · cable types are defaults — confirm against the D-Tools wire list.</text>`);
  o.push("</svg>");
  return o.join("\n");
}

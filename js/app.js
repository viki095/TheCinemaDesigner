// TheCinemaDesigner – AwiconTech · app shell: form (room model + brief), live design, outputs.
import { defaultProject, toRoom } from "./model.js";
import { runSpecs } from "./specs.js";
import { buildSheet, bounds } from "./cad.js";
import { toSVG, toDXF } from "./render.js";
import { buildSLD } from "./sld.js";
import { deviceRows, chasingRows, checksRows, toCSV, summary } from "./report.js";
import { makePDF } from "./pdf.js";
import { LIBRARY } from "./standards.js";
import { LEVELS } from "./rules/rp22.js";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const STORE = "thecinemadesigner.project.v1";
let project = withDefaults(load()) || defaultProject();
function withDefaults(p) { if (!p) return null; const d = defaultProject(); return { ...d, ...p, rp22: { ...d.rp22, ...(p.rp22 || {}) } }; }
let design, sheet, cadSvg, sldSvg, pdfBlob, viewer = null;

function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
function persist() { try { localStorage.setItem(STORE, JSON.stringify(project)); } catch { /* storage unavailable */ } }
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 3500); }
const slug = () => (project.project.name || "media-room").toLowerCase().replace(/[^a-z0-9]+/g, "-");

// ---------- saving files (works on GitHub Pages and inside a Claude artifact) ----------
const ARTIFACT_OK = new Set(["png", "svg", "pdf", "csv", "json", "txt", "zip", "html"]);
let downloadsNS;
async function getDownloads() {
  if (downloadsNS !== undefined) return downloadsNS;
  downloadsNS = window.claude?.use ? await window.claude.use("downloads").catch(() => null) : null;
  return downloadsNS;
}
async function saveFile(filename, data) {
  const ns = await getDownloads();
  if (ns) {
    let ext = filename.split(".").pop().toLowerCase();
    if (!ARTIFACT_OK.has(ext)) { // DXF / GLB go out inside a zip in the Claude viewer
      const zip = new window.JSZip(); zip.file(filename, data);
      data = await zip.generateAsync({ type: "blob" }); filename = filename.replace(/\.[^.]+$/, ".zip"); ext = "zip";
    }
    try { await ns.save({ filename, data }); toast(`Saved ${filename}`); }
    catch (e) { toast(e?.code === "declined" ? "Download cancelled" : `Couldn't save: ${e?.message || e}`); }
    return;
  }
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- form ----------
const get = (path) => path.split(".").reduce((o, k) => o?.[k], project);
const set = (path, v) => { const ks = path.split("."); const last = ks.pop(); ks.reduce((o, k) => o[k], project)[last] = v; };
const MATERIALS = ["Brick", "AAC block", "RCC", "Mivan (RCC)", "Drywall", "Concrete block"];
const LAYOUTS = ["5.1.2", "5.1.4", "5.2.4", "7.1.2", "7.1.4", "7.2.4", "7.2.6", "9.1.4", "9.2.4", "9.2.6", "9.4.6"];

function f(path, label, type = "number", opts = {}) {
  const v = get(path), cls = opts.full ? ' class="full"' : "";
  if (type === "select") return `<label${cls}>${label}<select data-p="${path}">${opts.options.map(o => `<option${String(o) === String(v) ? " selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
  if (type === "check") return `<label class="check${opts.full ? " full" : ""}"><input type="checkbox" data-p="${path}"${v ? " checked" : ""}> ${label}</label>`;
  return `<label${cls}>${label}<input type="${type}" data-p="${path}" value="${esc(v)}"${type === "number" ? ` step="${opts.step || 10}" inputmode="decimal"` : ""}></label>`;
}

function renderForm() {
  const P = project;
  $("#form").innerHTML = `
  <details open><summary>Project <small>title block</small></summary><div class="grid">
    ${f("project.name", "Room / project", "text", { full: 1 })}${f("project.client", "Client", "text")}${f("project.site", "Site", "text")}
    ${f("project.drawingNo", "Drawing no.", "text")}${f("project.revision", "Revision", "text")}
    ${f("project.date", "Date", "date")}${f("project.floorLevel", "Floor level", "text")}
    ${f("project.designer", "Designed by", "text", { full: 1 })}
    <label class="full">Company logo (PNG/JPG, for header + PDF title block)<input type="file" id="logoFile" accept="image/png,image/jpeg"></label>
  </div></details>
  <details open><summary>Room <small>mm</small></summary><div class="grid">
    ${f("room.width", "Width (side wall to side wall)")}${f("room.length", "Length (screen to rear wall)")}
    ${f("room.height", "Ceiling height")}<span></span>
    <label class="full">Import LiDAR scan (Polycam / Metaroom: OBJ, GLB, GLTF, USDZ)<input type="file" id="scanFile" accept=".obj,.glb,.gltf,.usdz"></label>
    <p class="hint full" id="scanInfo">The scan's bounding box fills width, length and height. Keep the scan square to the room and confirm key dimensions with a laser meter.</p>
  </div></details>
  <details><summary>Walls <small>thickness + material</small></summary><div class="grid">
    ${["front", "rear", "left", "right"].map(w => `${f(`walls.${w}.thickness`, `${w[0].toUpperCase() + w.slice(1)} wall thk`)}${f(`walls.${w}.material`, "Material", "select", { options: MATERIALS })}`).join("")}
    <p class="hint full">RCC / Mivan walls are flagged: no chasing, surface raceway or furring instead.</p>
  </div></details>
  <details><summary>Doors & windows <small>${P.openings.length}</small></summary><div class="list">
    ${P.openings.map((o, i) => `<div class="item">
      ${f(`openings.${i}.wall`, "Wall", "select", { options: ["front", "rear", "left", "right"] })}${f(`openings.${i}.kind`, "Type", "select", { options: ["door", "window", "vent", "niche"] })}${f(`openings.${i}.label`, "Label", "text")}
      ${f(`openings.${i}.offset`, "Offset")}${f(`openings.${i}.width`, "Width")}${f(`openings.${i}.height`, "Height")}
      ${f(`openings.${i}.sill`, "Sill")}<span></span><button class="x" data-del="openings.${i}">Remove</button></div>`).join("")}
    <button class="btn" data-add="openings">+ Add door / window</button>
    <p class="hint">Offset: front/rear walls from the left wall; side walls from the screen wall.</p>
  </div></details>
  <details open><summary>Seating <small>${P.seating.rows.length} rows</small></summary><div class="list">
    ${P.seating.rows.map((r, i) => `<div class="item">
      ${f(`seating.rows.${i}.distance`, `Row ${i + 1} from screen`)}${f(`seating.rows.${i}.seats`, "Seats", "number", { step: 1 })}${f(`seating.rows.${i}.riser`, "Riser")}
      ${i ? `<span></span><span></span><button class="x" data-del="seating.rows.${i}">Remove</button>` : ""}</div>`).join("")}
    <button class="btn" data-add="rows">+ Add row</button>
    <div class="grid">${f("seating.earHeight", "Ear height (seated)")}${f("seating.mlpRow", "MLP row (0 = first)", "number", { step: 1 })}</div>
  </div></details>
  <details open><summary>Screen & projector</summary><div class="grid">
    ${f("screen.standard", "Viewing-angle standard", "select", { options: ["THX", "SMPTE"] })}${f("screen.aspect", "Aspect ratio", "select", { options: ["1.78", "1.9", "2", "2.35", "2.4"] })}
    ${f("screen.bottomHeight", "Screen bottom height")}${f("screen.maxWidth", "Max width (0 = auto)")}
    ${f("projector.model", "Projector model", "text", { full: 1 })}
    ${f("projector.throwMin", "Throw ratio min", "number", { step: 0.01 })}${f("projector.throwMax", "Throw ratio max", "number", { step: 0.01 })}
  </div></details>
  <details open><summary>Audio <small>Dolby layout</small></summary><div class="grid">
    ${f("audioLayout", "Speaker layout", "select", { options: LAYOUTS, full: 1 })}
  </div></details>
  <details open><summary>CEDIA RP22 <small>performance level</small></summary><div class="grid">
    ${f("rp22.targetLevel", "Target level", "select", { options: [1, 2, 3, 4] })}${f("rp22.frontLR", "Front L/R placement", "select", { options: ["screen", "dolby"] })}
    <p class="hint full">Level ${+P.rp22.targetLevel}: ${LEVELS[+P.rp22.targetLevel] || ""}. "screen" = L/R at the screen edges (RP22 §5.5.1); "dolby" = ±26°.</p>
    ${f("rp22.screenSens", "Screen spk sensitivity (dB @1 m, 2.83 V)", "number", { step: 0.5 })}${f("rp22.screenPower", "Screen spk peak power (W)")}
    ${f("rp22.otherSens", "Surround/height sensitivity (dB)", "number", { step: 0.5 })}${f("rp22.otherPower", "Surround/height peak power (W)")}
    ${f("rp22.subMaxSpl", "Subwoofer max SPL (dB @1 m, each)", "number", { step: 0.5 })}${f("rp22.roomGain", "Room / boundary gain (dB)", "number", { step: 1 })}
    ${f("rp22.bassExtension", "In-room bass −3 dB (Hz)", "number", { step: 1 })}${f("rp22.ncb", "Noise floor target (NCB)", "number", { step: 1 })}
    ${f("rp22.bassManaged", "Subs also carry bass management (+4 dB)", "check", { full: 1 })}
    ${f("rp22.upfiring", "Upfiring / elevation modules instead of ceiling speakers", "check", { full: 1 })}
    <p class="hint full">Values from speaker datasheets (CTA-2034 / AES75 where available). SPL is predicted with inverse-square loss from each speaker to the RSP.</p>
  </div></details>
  <details><summary>Catalogues <small>brief</small></summary><div class="grid">
    ${f("catalogues.recliner.name", "Recliner (catalogue)", "text", { full: 1 })}
    ${f("seating.seatWidth", "Recliner width")}${f("seating.seatDepth", "Depth fully reclined")}
    ${f("catalogues.recliner.color", "Recliner colour", "color")}<span></span>
    ${f("catalogues.upholstery.name", "Upholstery / acoustic fabric", "text", { full: 1 })}${f("catalogues.upholstery.color", "Fabric colour", "color")}<span></span>
    ${f("catalogues.carpet.name", "Carpet", "text", { full: 1 })}${f("catalogues.carpet.color", "Carpet colour", "color")}<span></span>
    ${f("catalogues.lights.fixture", "Wall light fixture", "text", { full: 1 })}
    ${f("catalogues.lights.wallLights", "Wall lights (qty)", "number", { step: 1 })}<span></span>
    ${f("catalogues.lights.starCeiling", "Fibre-optic star ceiling", "check")}${f("catalogues.lights.stepLights", "Riser step lights", "check")}
  </div></details>`;
}

$("#form").addEventListener("input", e => {
  const p = e.target.dataset.p; if (!p) return;
  const t = e.target; const old = get(p);
  set(p, t.type === "checkbox" ? t.checked : (t.type === "number" || typeof old === "number") && t.value !== "" && !isNaN(+t.value) ? +t.value : t.value);
  schedule();
});
$("#form").addEventListener("click", e => {
  const add = e.target.dataset.add, del = e.target.dataset.del;
  if (add === "openings") project.openings.push({ wall: "left", kind: "window", label: "Window", offset: 1000, width: 1200, height: 1200, sill: 900 });
  if (add === "rows") { const r = project.seating.rows, last = r[r.length - 1]; r.push({ distance: last.distance + 2100, seats: last.seats, riser: last.riser + 450 }); }
  if (del) { const ks = del.split("."); const i = +ks.pop(); ks.reduce((o, k) => o[k], project).splice(i, 1); }
  if (add || del) { renderForm(); schedule(); }
});
$("#form").addEventListener("change", async e => {
  if (e.target.id === "logoFile" && e.target.files[0]) {
    const r = new FileReader(); r.onload = () => { project.logoDataUrl = r.result; showLogo(); persist(); toast("Logo added to header and PDF title block"); }; r.readAsDataURL(e.target.files[0]);
  }
  if (e.target.id === "scanFile" && e.target.files[0]) {
    await ensureViewer();
    try {
      const d = await viewer.importScan(e.target.files[0]);
      $("#scanInfo").innerHTML = `Scan box: <b>${d.width} × ${d.length} × ${d.height} mm</b>. <button class="btn" id="applyScan">Use these dimensions</button>`;
      $("#applyScan").onclick = () => { Object.assign(project.room, d); renderForm(); schedule(); toast("Room dimensions taken from the scan"); };
      selectTab("r3d");
    } catch (err) { $("#scanInfo").textContent = `Couldn't read the scan: ${err.message}`; }
  }
});
function showLogo() { const i = $("#logoImg"); if (project.logoDataUrl) { i.src = project.logoDataUrl; i.style.display = "block"; } else i.style.display = "none"; }

// ---------- compute + render ----------
let timer;
function schedule() { clearTimeout(timer); timer = setTimeout(update, 250); }

function update() {
  const err = $("#err");
  try {
    design = runSpecs(toRoom(project));
    sheet = buildSheet(design, project);
    cadSvg = toSVG(sheet);
    renderCAD();
    sldSvg = buildSLD(design, project);
    $("#sldView").innerHTML = sldSvg;
    renderReports();
    const s = summary(design);
    $("#chips").innerHTML = `<span class="chip pass">${s.pass} pass</span>${s.warn ? `<span class="chip warn">${s.warn} warn</span>` : ""}${s.fail ? `<span class="chip fail">${s.fail} fail</span>` : ""}`;
    $("#chips").innerHTML += `<span class="chip ${design.rp22.level >= design.rp22.target ? "pass" : design.rp22.level ? "warn" : "fail"}">RP22 L${design.rp22.level}</span>`;
    renderStandards();
    if (viewer) viewer.build(design, project);
    pdfBlob = null; $("#dlPDF").disabled = true;
    persist(); err.style.display = "none";
  } catch (e) { console.error(e); err.textContent = `Couldn't build the design: ${e.message}`; err.style.display = "block"; }
}

let vb = null;
function renderCAD() {
  const v = $("#cadView"); v.innerHTML = cadSvg;
  const svg = v.querySelector("svg");
  svg.setAttribute("height", "100%"); svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  if (vb) svg.setAttribute("viewBox", vb.join(" "));
}
(function panZoom() {
  const v = $("#cadView"); let drag = null;
  const cur = () => v.querySelector("svg").getAttribute("viewBox").split(/\s+/).map(Number);
  v.addEventListener("wheel", e => {
    e.preventDefault(); const b = cur(), r = v.getBoundingClientRect();
    const k = e.deltaY > 0 ? 1.15 : 1 / 1.15;
    const sc = Math.max(b[2] / r.width, b[3] / r.height);
    const ox = (r.width - b[2] / sc) / 2, oy = (r.height - b[3] / sc) / 2;
    const mx = b[0] + (e.clientX - r.left - ox) * sc, my = b[1] + (e.clientY - r.top - oy) * sc;
    vb = [mx - (mx - b[0]) * k, my - (my - b[1]) * k, b[2] * k, b[3] * k];
    v.querySelector("svg").setAttribute("viewBox", vb.join(" "));
  }, { passive: false });
  v.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, b: cur() }; v.setPointerCapture(e.pointerId); v.style.cursor = "grabbing"; });
  v.addEventListener("pointermove", e => {
    if (!drag) return; const r = v.getBoundingClientRect(), b = drag.b;
    const sc = Math.max(b[2] / r.width, b[3] / r.height);
    vb = [b[0] - (e.clientX - drag.x) * sc, b[1] - (e.clientY - drag.y) * sc, b[2], b[3]];
    v.querySelector("svg").setAttribute("viewBox", vb.join(" "));
  });
  v.addEventListener("pointerup", () => { drag = null; v.style.cursor = ""; });
  v.addEventListener("dblclick", () => { vb = null; renderCAD(); });
})();

function table(rows, statusCol = -1) {
  const [h, ...b] = rows;
  return `<table><thead><tr>${h.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${b.map(r => `<tr>${r.map((c, i) => `<td${i === statusCol ? ` class="s ${esc(c)}"` : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function renderReports() {
  const w = design.warnings;
  $("#repView").innerHTML = `
    <h3>Compliance checks</h3>${table(checksRows(design), 4)}
    ${w.length ? `<h3>Site warnings</h3><ul class="warns">${w.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    <h3>Chasing schedule</h3>${table(chasingRows(design))}
    <h3>Device & finishes list (D-Tools import)</h3>${table(deviceRows(design, project))}
    <p class="hint">Dolby angle ranges are built in from published guidance; verify against the current Dolby installation guidelines. CEDIA RP22 checks use the datasheet values in the CEDIA RP22 section; see the Standards tab for the full scorecard.</p>`;
}

function rp22Rows() {
  const r = design.rp22;
  const v = (p, k) => { const a = p.dir === "bool" ? p.allowed.map(x => (x ? "Yes" : "No")) : (p[k] || p.min || p.max); return a.map(x => (x === null ? "N/A" : x)); };
  const rows = [["#", "Parameter", "Unit", "Target", "Level 1", "Level 2", "Level 3", "Level 4", "This design", "Level", "Worst seat", "Ref"]];
  for (const p of r.params) {
    const lim = v(p, p.dir === "min" ? "min" : "max");
    rows.push([p.n, p.name, p.unit, p.dir === "bool" ? "-" : p.dir === "min" ? "Min" : "Max", ...lim,
      p.na ? "Not used" : p.display, p.level === null ? (p.na ? "-" : "Pending") : `L${p.level}`, p.worst || "", p.ref]);
  }
  return rows;
}
function renderStandards() {
  const r = design.rp22, T = r.target;
  const lib = LIBRARY.map(d => `<tr><td><b>${esc(d.doc)}</b><br><span class="hint">${esc(d.title)}</span></td><td class="pri ${d.priority}">${d.priority}</td>
    <td>${esc(d.dept)}</td><td><span class="st ${d.status}">${{ loaded: "Loaded", partial: "Built-in, verify", awaiting: "Awaiting PDF" }[d.status]}</span>${d.edition ? `<br><span class="hint">${esc(d.edition)}</span>` : ""}</td>
    <td>${esc(d.drives)}${d.rules ? `<br><span class="hint">${d.rules} parameters extracted</span>` : ""}</td></tr>`).join("");
  const rows = rp22Rows(), [h, ...b] = rows;
  const sc = b.map((row, i) => { const p = r.params[i];
    return `<tr>${row.map((c, j) => `<td class="${j === 3 + T ? "tgt" : ""}${j === 9 ? ` s ${p.status} L${p.level}` : ""}">${esc(c)}</td>`).join("")}</tr>`; }).join("");
  $("#stdView").innerHTML = `
    <h3>Standards library</h3>
    <div class="std-wrap"><table><thead><tr><th>Document</th><th>Priority</th><th>Department</th><th>Status</th><th>Drives in the specs engine</th></tr></thead><tbody>${lib}</tbody></table></div>
    <p class="hint">To add a document: upload the PDF to Claude, which extracts its rules into <code>js/rules/&lt;id&gt;.js</code> with clause and page references. The licensed PDFs stay out of the repository.</p>
    <h3>CEDIA/CTA-RP22 scorecard</h3>
    <div class="lvl"><b>${r.level ? `Level ${r.level}` : "Below L1"}</b><span>Predicted room level (RSP + adjacent seat ${esc(r.adjacent.label)})<br>
      Target Level ${T} · limited by ${r.limiting.map(n => `#${n}`).join(", ")}</span></div>
    <div class="std-wrap"><table><thead><tr>${h.map((c, j) => `<th class="${j === 3 + T ? "tgt" : ""}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${sc}</tbody></table></div>
    <h3>RP22 design guidance</h3>${table([["Check", "This design", "Recommendation", "Ref", "Status"], ...r.guide.map(g => [g.name, g.value, g.target, g.ref, g.status])], 4)}
    <p class="hint">Prediction from geometry and datasheet values (inverse-square propagation, entered room gain). Parameters 16, 17 and 19–21 need off-axis data, the acoustics module or commissioning measurements. Source: CEDIA/CTA-RP22 v1.0 (Aug 2023), Appendix A.</p>`;
}

// ---------- tabs ----------
function selectTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === `p-${name}`));
  if (name === "r3d") ensureViewer().then(() => viewer.resize());
  try { history.replaceState(null, "", `#${name}`); } catch { /* sandboxed */ }
}
document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => selectTab(t.dataset.tab)));

async function ensureViewer() {
  if (viewer) return viewer;
  const { Viewer } = await import("./view3d.js");
  viewer = new Viewer($("#v3d"));
  $("#vrslot").appendChild(viewer.vrButton);
  viewer.build(design, project); viewer.resize();
  return viewer;
}

// ---------- buttons ----------
$("#dlDXF").onclick = () => saveFile(`${slug()}-layout.dxf`, toDXF(sheet));
$("#dlSVG").onclick = () => saveFile(`${slug()}-layout.svg`, cadSvg);
$("#fitCAD").onclick = () => { vb = null; renderCAD(); };
$("#mkPDF").onclick = async () => {
  const b = $("#mkPDF"); b.disabled = true; b.textContent = "Generating…";
  try {
    const bb = bounds(sheet), aspect = (bb.x1 - bb.x0) / (bb.y1 - bb.y0);
    pdfBlob = await makePDF({ design, project, cadSvg: toSVG(sheet, { paperWidthMm: aspect < 1 ? 270 : 300 }), sldSvg, aspect });
    $("#pdfFrame").src = URL.createObjectURL(pdfBlob); $("#dlPDF").disabled = false;
  } catch (e) { console.error(e); toast(`PDF failed: ${e.message}`); }
  b.disabled = false; b.textContent = "Generate A3 PDF";
};
$("#dlPDF").onclick = () => pdfBlob && saveFile(`${slug()}-${project.project.drawingNo}-${project.project.revision}.pdf`, pdfBlob);
$("#dlSLD").onclick = () => saveFile(`${slug()}-SLD.svg`, sldSvg);
$("#dlDev").onclick = () => saveFile(`${slug()}-device-list.csv`, toCSV(deviceRows(design, project)));
$("#dlChase").onclick = () => saveFile(`${slug()}-chasing-schedule.csv`, toCSV(chasingRows(design)));
$("#dlRP22").onclick = () => saveFile(`${slug()}-RP22-scorecard.csv`, toCSV(rp22Rows()));
$("#dlChecks").onclick = () => saveFile(`${slug()}-compliance.csv`, toCSV(checksRows(design)));
$("#v3dOverview").onclick = () => viewer?.overview();
$("#v3dSeat").onclick = () => viewer?.seatView();
$("#dlGLB").onclick = async () => { await ensureViewer(); saveFile(`${slug()}-room.glb`, await viewer.exportGLB()); };
$("#dlPNG").onclick = async () => { await ensureViewer(); const b = await (await fetch(viewer.snapshot())).blob(); saveFile(`${slug()}-render.png`, b); };
$("#showScan").onchange = e => viewer?.toggleScan(e.target.checked);
$("#btnSave").onclick = () => saveFile(`${slug()}.cinema.json`, JSON.stringify(project, null, 2));
$("#btnSample").onclick = () => { project = defaultProject(); vb = null; renderForm(); update(); toast("Sample media room loaded"); };
$("#openFile").onchange = e => {
  const file = e.target.files[0]; if (!file) return;
  file.text().then(t => { project = withDefaults(JSON.parse(t)); vb = null; renderForm(); showLogo(); update(); toast(`Opened ${file.name}`); })
    .catch(err => toast(`Couldn't open: ${err.message}`));
};

renderForm(); showLogo(); update();
const start = location.hash.slice(1); if (["cad", "pdf", "r3d", "sld", "rep", "std"].includes(start)) selectTab(start);

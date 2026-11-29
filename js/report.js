// Reports — compliance table, warnings, chasing schedule, D-Tools device list (CSV).
const f0 = v => Math.round(v).toLocaleString("en-IN");
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
export const toCSV = rows => rows.map(r => r.map(csvCell).join(",")).join("\r\n");

export function deviceRows(design, project) {
  const loc = project.project.name || "Media room";
  const rows = [["Location", "System", "Item", "Model / spec", "Qty", "Position (x, y, z mm)", "Notes"]];
  for (const s of design.speakers) {
    const sys = s.kind === "sub" ? "Audio – subwoofer" : s.kind === "height" ? "Audio – height" : "Audio – bed";
    rows.push([loc, sys, `${s.id} ${s.name}`, "", 1, `${f0(s.x)}, ${f0(s.y)}, ${f0(s.z)}`, s.wall === "ceiling" ? "Ceiling" : `${s.wall} wall`]);
  }
  const scr = design.screen;
  rows.push([loc, "Video", "Projection screen", `${f0(scr.width)} × ${f0(scr.height)} mm, ${project.screen.aspect}:1, ${scr.diagIn.toFixed(0)}"`, 1, `bottom @${f0(scr.z0)}`, project.screen.standard]);
  rows.push([loc, "Video", "Projector", project.projector.model, 1, `${f0(design.projector.x)}, ${f0(design.projector.y)}, ${f0(design.projector.z)}`, `Throw ${f0(design.projector.throw)} mm`]);
  const seats = project.seating.rows.reduce((a, r) => a + +r.seats, 0);
  rows.push([loc, "Furniture", "Recliner", project.catalogues.recliner.name, seats, "", `${project.seating.rows.length} rows`]);
  const L = project.catalogues.lights;
  if (L.starCeiling) rows.push([loc, "Lighting", "Fibre-optic star ceiling", "", 1, "", ""]);
  if (+L.wallLights) rows.push([loc, "Lighting", "Wall light", L.fixture, +L.wallLights, "", ""]);
  if (L.stepLights) rows.push([loc, "Lighting", "Step light", "", project.seating.rows.filter(r => +r.riser > 0).length * 2, "", "Riser fronts"]);
  rows.push([loc, "Acoustics", "Acoustic fabric panels", project.catalogues.upholstery.name, 1, "", "Side + rear walls (zone)"]);
  rows.push([loc, "Finishes", "Carpet", project.catalogues.carpet.name, `${f0(project.room.width * project.room.length / 1e6)} m²`, "", ""]);
  return rows;
}

export function chasingRows(design) {
  return [["Item", "Wall", "Material", "Chase length (mm)", "Chase size", "Action"],
    ...design.chasing.map(c => [c.item, c.wall, c.material, c.length, c.size, c.action])];
}

export function checksRows(design) {
  return [["Group", "Check", "Value", "Target", "Status"], ...design.checks.map(c => [c.group, c.name, c.value, c.target, c.status])];
}

export function summary(design) {
  const n = s => design.checks.filter(c => c.status === s).length;
  return { pass: n("PASS"), warn: n("WARN"), fail: n("FAIL"), info: n("INFO") };
}

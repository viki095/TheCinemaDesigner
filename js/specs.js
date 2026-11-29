import { evaluateRP22 } from "./rp22.js";

// Specs engine — turns the room model + brief into a checked design.
// Units: millimetres. Plan coords: x = 0 left wall (facing screen) -> W right wall,
// y = 0 screen (front) wall -> L rear wall, z = 0 finished floor.

export const NO_CHASE = ["rcc", "concrete", "mivan", "shear wall"];
export const VIEW_ANGLE = { SMPTE: 30, THX: 40 };
const SIDE_CLEAR = 300;

// Nominal azimuths and ranges (degrees from screen centre, measured at the MLP).
// Based on published Dolby Atmos home-theater guidance — verify against the current
// Dolby installation guidelines before issuing drawings.
export const BED = {
  L: { az: -26, range: [22, 30] }, R: { az: 26, range: [22, 30] },
  Lw: { az: -60, range: [50, 70] }, Rw: { az: 60, range: [50, 70] },
  Ls: { az: -100, range: [90, 110] }, Rs: { az: 100, range: [90, 110] },
  Lrs: { az: -142, range: [135, 150] }, Rrs: { az: 142, range: [135, 150] },
};
export const HEIGHT_RANGE = { front: [30, 55], middle: [65, 100], rear: [125, 150] };

export function parseLayout(s) {
  const [beds, subs, heights] = String(s).split(".").map(n => parseInt(n, 10) || 0);
  return { beds, subs, heights };
}

export function mlp(room) {
  const r = room.seating.rows[room.seating.mlpRow] || room.seating.rows[0];
  return { x: room.width / 2, y: r.distance, z: r.riser + room.seating.earHeight };
}

export function wallLength(room, wall) {
  return wall === "front" || wall === "rear" ? room.width : room.length;
}

export function isChaseable(room, wall) {
  const m = (room.walls[wall]?.material || "").toLowerCase();
  return !NO_CHASE.some(k => m.includes(k));
}

export function sizeScreen(room) {
  const target = VIEW_ANGLE[room.screen.standard] ?? 30;
  const m = mlp(room);
  let width = 2 * m.y * Math.tan((target / 2) * Math.PI / 180);
  let maxW = room.width - 2 * SIDE_CLEAR;
  if (room.screen.maxWidth) maxW = Math.min(maxW, room.screen.maxWidth);
  let limited = width > maxW;
  width = Math.min(width, maxW);
  let height = width / room.screen.aspect;
  const z0 = room.screen.bottomHeight;
  if (z0 + height > room.height - 150) {
    height = room.height - 150 - z0; width = height * room.screen.aspect; limited = true;
  }
  const x0 = (room.width - width) / 2;
  const actual = 2 * Math.atan(width / 2 / m.y) * 180 / Math.PI;
  return { x0, x1: x0 + width, z0, z1: z0 + height, width, height,
    diagIn: Math.hypot(width, height) / 25.4, target, actual, limited };
}

export function placeProjector(room, scr) {
  const tmin = room.projector.throwMin * scr.width;
  const tmax = room.projector.throwMax * scr.width;
  const maxY = room.length - 400;
  const throwD = Math.min(Math.max(maxY, tmin), tmax);
  return { x: room.width / 2, y: throwD, z: room.height - 250, throw: throwD, tmin, tmax, fits: tmin <= maxY };
}

function rayToWall(room, m, azDeg) {
  const a = azDeg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
  const hits = [];
  if (dx > 1e-6) hits.push({ t: (room.width - m.x) / dx, wall: "right" });
  if (dx < -1e-6) hits.push({ t: (0 - m.x) / dx, wall: "left" });
  if (dy > 1e-6) hits.push({ t: (room.length - m.y) / dy, wall: "rear" });
  if (dy < -1e-6) hits.push({ t: (0 - m.y) / dy, wall: "front" });
  const h = hits.filter(h => h.t > 0).sort((p, q) => p.t - q.t)[0];
  return { x: m.x + dx * h.t, y: m.y + dy * h.t, wall: h.wall };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function placeSpeakers(room, scr) {
  const L = parseLayout(room.audioLayout);
  const m = mlp(room);
  const maxEar = Math.max(...room.seating.rows.map(r => r.riser)) + room.seating.earHeight;
  // CEDIA RP22 §5.6.3: raise the surround plane ~300 mm above the listening plane for head clearance
  const surZ = Math.min(maxEar + 300, room.height - 350);
  const lcrZ = scr.z0 + scr.height * 0.45;
  const out = [];
  // Front L/R: RP22 §5.5.1 — match the screen's visual angle (acoustic centres just inside the screen edges,
  // behind an acoustically transparent screen). Alternative: Dolby nominal ±26°.
  const lrX = room.frontLR === "dolby"
    ? clamp(m.y * Math.tan(26 * Math.PI / 180), 0, room.width / 2 - 250)
    : clamp(scr.width / 2 - 150, 300, room.width / 2 - 250);
  out.push({ id: "C", name: "Centre", kind: "bed", wall: "front", x: room.width / 2, y: 0, z: lcrZ });
  out.push({ id: "L", name: "Front left", kind: "bed", wall: "front", x: m.x - lrX, y: 0, z: lcrZ });
  out.push({ id: "R", name: "Front right", kind: "bed", wall: "front", x: m.x + lrX, y: 0, z: lcrZ });
  const surr = L.beds >= 9 ? ["Lw", "Rw", "Ls", "Rs", "Lrs", "Rrs"]
    : L.beds >= 7 ? ["Ls", "Rs", "Lrs", "Rrs"] : L.beds >= 5 ? ["Ls", "Rs"] : [];
  const names = { Lw: "Left wide", Rw: "Right wide", Ls: "Left side surround", Rs: "Right side surround",
    Lrs: "Left rear surround", Rrs: "Right rear surround" };
  for (const id of surr) {
    let az = BED[id].az;
    if (L.beds === 5 && (id === "Ls" || id === "Rs")) az = Math.sign(az) * 110;
    const p = rayToWall(room, m, az);
    out.push({ id, name: names[id], kind: "bed", wall: p.wall, x: p.x, y: p.y, z: surZ });
  }
  // RP22 §5.7: wides at the median angle — the physical midpoint between front L/R and the first side surround.
  for (const [w, f, s] of [["Lw", "L", "Ls"], ["Rw", "R", "Rs"]]) {
    const W = out.find(o => o.id === w), F = out.find(o => o.id === f), S = out.find(o => o.id === s);
    if (!W || !F || !S || room.frontLR === "dolby") continue;
    const az = Math.atan2((F.x + S.x) / 2 - m.x, m.y - (F.y + S.y) / 2) * 180 / Math.PI;
    Object.assign(W, rayToWall(room, m, az), { z: lcrZ });
  }
  // Height speakers, in line with front L/R
  const dz = room.height - m.z;
  const off = dz / Math.tan(45 * Math.PI / 180);
  // RP22 §5.8.1: upper front at/forward of the front of the listening area, upper back behind its rear.
  const rowY = room.seating.rows.map(r => r.distance);
  const hy = { front: clamp(Math.min(m.y - off, Math.min(...rowY) - 200), 300, room.length - 300), middle: m.y,
    rear: clamp(Math.max(m.y + off, Math.max(...rowY) + 200), 300, room.length - 300) };
  const hx = [m.x - lrX * 0.9, m.x + lrX * 0.9];
  const sets = L.heights >= 6 ? ["front", "middle", "rear"] : L.heights >= 4 ? ["front", "rear"]
    : L.heights >= 2 ? ["middle"] : [];
  for (const s of sets) {
    ["L", "R"].forEach((side, i) => out.push({ id: `T${s[0].toUpperCase()}${side}`,
      name: `Top ${s} ${side === "L" ? "left" : "right"}`, kind: "height", pos: s, wall: "ceiling",
      x: hx[i], y: hy[s], z: room.height }));
  }
  // Subwoofers — starting positions on the front wall; final positions come from the acoustics module.
  const subPos = L.subs >= 4 ? [[0.25, "front"], [0.75, "front"], [0.25, "rear"], [0.75, "rear"]]
    : L.subs === 3 ? [[0.25, "front"], [0.75, "front"], [0.5, "rear"]]
    : L.subs === 2 ? [[0.12, "front"], [0.88, "front"]] : L.subs === 1 ? [[0.12, "front"]] : [];
  subPos.forEach(([f, w], i) => out.push({ id: `SW${i + 1}`, name: `Subwoofer ${i + 1}`, kind: "sub", wall: w,
    x: room.width * f, y: w === "front" ? 300 : room.length - 300, z: 300 }));
  return out;
}

// Position along a wall, plan-aligned (matches the fold-out elevations):
// front/rear walls measured from the LEFT wall, side walls measured from the FRONT (screen) wall.
export function alongWall(room, wall, p) {
  return wall === "front" || wall === "rear" ? p.x : p.y;
}

export function runSpecs(room) {
  const scr = sizeScreen(room);
  const proj = placeProjector(room, scr);
  const spk = placeSpeakers(room, scr);
  const m = mlp(room);
  const checks = [], warnings = [];
  const add = (group, name, value, target, status) => checks.push({ group, name, value, target, status });
  const f0 = v => Math.round(v).toLocaleString("en-IN");

  // THX / SMPTE
  add("THX / SMPTE", "Horizontal viewing angle at MLP", `${scr.actual.toFixed(1)}°`,
    `${scr.target}° (${room.screen.standard})`, Math.abs(scr.actual - scr.target) <= 3 ? "PASS" : "WARN");
  add("THX / SMPTE", "Screen size", `${f0(scr.width)} × ${f0(scr.height)} mm (${scr.diagIn.toFixed(0)}")`,
    scr.limited ? "Limited by room" : "Sized to target", scr.limited ? "WARN" : "PASS");
  const rows = room.seating.rows;
  for (let i = 1; i < rows.length; i++) {
    const b = rows[i], f = rows[i - 1];
    const ey = b.distance, ez = b.riser + room.seating.earHeight + 100; // eye ~100 above ear
    const lineZ = scr.z0 + (ez - scr.z0) * (f.distance / ey);
    const head = f.riser + room.seating.earHeight + 200; // top of head
    const clr = lineZ - head;
    add("THX / SMPTE", `Sightline row ${i + 1} over row ${i}`, `${f0(clr)} mm clearance`, "≥ 0 mm",
      clr >= 0 ? "PASS" : "FAIL");
    if (clr < 0) warnings.push(`Row ${i + 1} cannot see the bottom of the screen over row ${i}. Raise its riser by about ${f0(-clr * ey / (ey - f.distance))} mm, raise the screen, or stagger the seats.`);
    const gap = b.distance - f.distance;
    add("Seating", `Row ${i} → ${i + 1} spacing`, `${f0(gap)} mm`, `≥ ${f0(room.seating.seatDepth + 300)} mm (reclined + 300)`,
      gap >= room.seating.seatDepth + 300 ? "PASS" : "FAIL");
  }
  const last = rows[rows.length - 1];
  const rearGap = room.length - (last.distance + room.seating.seatDepth * 0.35);
  add("Seating", "Back row to rear wall", `${f0(rearGap)} mm`, "≥ 300 mm for recline", rearGap >= 300 ? "PASS" : "FAIL");
  const rowW = Math.max(...rows.map(r => r.seats)) * room.seating.seatWidth;
  add("Seating", "Widest row fits", `${f0(rowW)} mm`, `≤ ${f0(room.width - 1200)} mm (600 aisle each side)`,
    rowW <= room.width - 1200 ? "PASS" : "WARN");
  add("THX / SMPTE", "Projector throw", `${f0(proj.throw)} mm`, `${f0(proj.tmin)}–${f0(proj.tmax)} mm`, proj.fits ? "PASS" : "FAIL");
  if (!proj.fits) warnings.push(`Projector lens can't reach: minimum throw ${f0(proj.tmin)} mm is longer than the room allows. Choose a shorter-throw lens.`);

  // Dolby
  for (const s of spk.filter(s => s.kind === "bed" && BED[s.id])) {
    const az = Math.abs(Math.atan2(s.x - m.x, m.y - s.y) * 180 / Math.PI);
    const [a, b] = BED[s.id].range;
    add("Dolby", `${s.name} azimuth`, `${az.toFixed(0)}°`, `${a}–${b}°`, az >= a - 2 && az <= b + 2 ? "PASS" : "WARN");
  }
  for (const s of spk.filter(s => s.kind === "height")) {
    const el = Math.atan2(room.height - m.z, m.y - s.y) * 180 / Math.PI;
    const [a, b] = HEIGHT_RANGE[s.pos];
    s.elevation = el;
    if (s.id.endsWith("L")) add("Dolby", `Top ${s.pos} elevation`, `${el.toFixed(0)}°`, `${a}–${b}°`, el >= a && el <= b ? "PASS" : "WARN");
  }
  // CEDIA/CTA-RP22 — Performance Level prediction
  const rp22 = evaluateRP22({ speakers: spk, screen: scr, mlp: m }, room, room.rp22 || {});
  add("CEDIA RP22", "Predicted Performance Level (room)", rp22.level ? `Level ${rp22.level}` : "Below Level 1",
    `Level ${rp22.target} · limited by #${rp22.limiting.join(", #")}`, rp22.level >= rp22.target ? "PASS" : rp22.level ? "WARN" : "FAIL");
  for (const p of rp22.params) {
    if (p.na) continue;
    const t = p.dir === "bool" ? `L${rp22.target}: ${p.allowed[rp22.target - 1] ? "allowed" : "not allowed"}`
      : `L${rp22.target}: ${p.dir === "min" ? "≥" : "≤"} ${(p.dir === "min" ? p.min : p.max)[rp22.target - 1] ?? "n/a"} ${p.unit}`;
    add("CEDIA RP22", `#${p.n} ${p.name}`, p.level === null ? `Pending — ${p.needs || "data"}` : `${p.display} → L${p.level}`, `${t} (${p.ref})`, p.status);
  }
  for (const g of rp22.guide) add(g.ref.startsWith("§7") || g.ref.startsWith("§9") || g.ref.startsWith("§4") ? "Acoustics (RP22)" : "CEDIA RP22", g.name, g.value, `${g.target} (${g.ref})`, g.status);

  // Site: walls, openings, chasing
  for (const s of spk) {
    if (["front", "rear", "left", "right"].includes(s.wall)) {
      const along = alongWall(room, s.wall, s);
      for (const o of room.openings.filter(o => o.wall === s.wall)) {
        if (along > o.offset - 200 && along < o.offset + o.width + 200 && s.z > o.sill - 200 && s.z < o.sill + o.height + 200) {
          warnings.push(`${s.name} clashes with ${o.label || o.kind} on the ${s.wall} wall — shift it along the wall.`);
          add("Site", `${s.name} vs ${o.label || o.kind}`, "Clash", "No overlap", "FAIL");
        }
      }
    }
  }
  const chasing = [];
  for (const s of spk.filter(s => ["left", "right", "rear"].includes(s.wall) || (s.wall === "front" && s.kind === "sub"))) {
    const ok = isChaseable(room, s.wall);
    const len = s.kind === "sub" ? 0 : room.height - s.z;
    chasing.push({ item: s.name, wall: s.wall, material: room.walls[s.wall].material,
      length: Math.round(len), size: "40 × 40 mm (25 mm conduit)",
      action: s.kind === "sub" ? "Floor / skirting conduit" : ok ? "Vertical chase to false ceiling" : "DO NOT CHASE — surface raceway or furring" });
    if (!ok && s.kind !== "sub") warnings.push(`${s.name} is on the ${s.wall} wall, which is ${room.walls[s.wall].material.toUpperCase()}. Do not chase; use a surface raceway or build out the panel wall.`);
  }
  return { room, screen: scr, projector: proj, speakers: spk, mlp: m, checks, warnings, chasing, rp22 };
}

// CEDIA/CTA-RP22 module — predicts the Performance Level (1–4) of the design from geometry
// and speaker datasheet values, per the rules in js/rules/rp22.js.
// Prediction only: anechoic inverse-square propagation, no room gain (conservative).
import { PARAMS, PLACEMENT as PL } from "./rules/rp22.js";

const deg = r => r * 180 / Math.PI;
const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const db = x => 20 * Math.log10(x);
const norm360 = a => ((a % 360) + 360) % 360;
const P = Object.fromEntries(PARAMS.map(p => [p.n, p]));

// Highest level (0–4) whose threshold the value meets. null value → null (not evaluable).
export function levelFor(n, v) {
  const p = P[n];
  if (v === null || v === undefined || Number.isNaN(v)) return null;
  let best = 0;
  for (let L = 1; L <= 4; L++) {
    let ok;
    if (p.dir === "bool") ok = p.allowed[L - 1] || !v;
    else {
      const t = (p.dir === "min" ? p.min : p.max)[L - 1];
      if (t === null) ok = true;
      else if (p.dir === "min") ok = p.strict ? v > t : v >= t - 1e-9;
      else ok = v <= t + 1e-9;
    }
    if (!ok) break;
    best = L;
  }
  return best;
}

export function seats(room) {
  const s = [];
  room.seating.rows.forEach((r, ri) => {
    for (let i = 0; i < r.seats; i++) s.push({ row: ri, i, x: room.width / 2 + (i - (r.seats - 1) / 2) * room.seating.seatWidth,
      y: r.distance, z: r.riser + room.seating.earHeight, label: `R${ri + 1}S${i + 1}` });
  });
  return s;
}

function splSpread(group, seat, rsp) {
  if (group.length < 2) return null;
  const rel = group.map(s => -db(d3(s, seat) / d3(s, rsp)));
  return Math.max(...rel) - Math.min(...rel);
}

function maxSurroundGap(sur, seat) {
  if (sur.length < 2) return Infinity;
  const a = sur.map(s => norm360(deg(Math.atan2(s.x - seat.x, seat.y - s.y)))).sort((p, q) => p - q);
  const gaps = a.map((v, i) => (i === a.length - 1 ? a[0] + 360 : a[i + 1]) - v);
  // drop the gap that spans straight ahead (0°) — that's the screen
  const front = gaps.findIndex((g, i) => a[i] + g >= 360);
  return Math.max(...gaps.filter((_, i) => i !== front));
}

function maxUpperGap(rowsY, H, seat) {
  if (rowsY.length < 2) return Infinity;
  const a = rowsY.map(y => deg(Math.atan2(H - seat.z, seat.y - y))).sort((p, q) => p - q);
  return Math.max(...a.slice(1).map((v, i) => v - a[i]));
}

export function evaluateRP22(design, room, cfg) {
  const { speakers: spk, screen: scr } = design;
  const rsp = design.mlp;
  const all = seats(room);
  const mlpRow = room.seating.mlpRow || 0;
  const adj = all.filter(s => s.row === mlpRow).map(s => ({ s, d: Math.abs(s.x - rsp.x) })).filter(o => o.d > 1)
    .sort((a, b) => a.d - b.d)[0]?.s || all[0];
  const evalSeats = [{ ...rsp, label: "RSP" }, adj];
  const target = +cfg.targetLevel || 2;

  const screenSpk = spk.filter(s => ["L", "C", "R"].includes(s.id));
  const surr = spk.filter(s => s.kind === "bed" && !["L", "C", "R"].includes(s.id));
  const upper = spk.filter(s => s.kind === "height");
  const subs = spk.filter(s => s.kind === "sub");
  const rows = room.seating.rows;
  const frontY = Math.min(...rows.map(r => r.distance)), rearY = Math.max(...rows.map(r => r.distance));
  const xs = all.map(s => s.x), areaW = Math.max(...xs) - Math.min(...xs);

  const out = [];
  const perSeat = (n, fn, fmt) => {
    const v = evalSeats.map(fn), lv = v.map(x => levelFor(n, x));
    const allV = all.map(s => ({ s, v: fn(s) }));
    const worst = allV.map(o => ({ ...o, L: levelFor(n, o.v) })).sort((a, b) => a.L - b.L)[0];
    // report the worse of RSP / adjacent seat: lower level first, then the worse number
    const worse = (a, b) => P[n].dir === "min" ? a <= b : a >= b;
    const rv = v.reduce((a, b) => { const la = levelFor(n, a), lb = levelFor(n, b); return la < lb || (la === lb && worse(a, b)) ? a : b; });
    out.push({ n, value: rv, display: fmt(rv), level: Math.min(...lv), worst: worst && `${worst.s.label}: ${fmt(worst.v)} (L${worst.L})` });
  };
  const room1 = (n, v, display, extra = {}) => out.push({ n, value: v, display, level: levelFor(n, v), ...extra });
  const pending = n => out.push({ n, value: null, display: "Pending", level: null, needs: P[n].needs });
  const f1 = v => v.toFixed(1);

  // 1 — distance from each listener's head to nearest side / back wall
  perSeat(1, s => Math.min(s.x, room.width - s.x, room.length - s.y) / 1000, v => `${v.toFixed(2)} m`);
  // 2 — discrete speakers
  const discrete = spk.filter(s => s.kind !== "sub").length;
  room1(2, discrete, `${discrete}`);
  // 3 — screen speakers in zone: FL–FR angle vs screen angle, acoustic centres in middle third
  const L = spk.find(s => s.id === "L"), R = spk.find(s => s.id === "R");
  const audioAngle = L && R ? deg(Math.atan2(R.x - rsp.x, rsp.y)) - deg(Math.atan2(L.x - rsp.x, rsp.y)) : 0;
  const zLo = scr.z0 + scr.height * PL.screenSpeakerVertical.band[0], zHi = scr.z0 + scr.height * PL.screenSpeakerVertical.band[1];
  let outZone = 0;
  if (Math.abs(audioAngle - scr.actual) > PL.screenAngleMatchDeg) outZone += 2;
  outZone += screenSpk.filter(s => s.z < zLo || s.z > zHi).length;
  room1(3, outZone, `${outZone} (FL–FR ${audioAngle.toFixed(0)}° vs screen ${scr.actual.toFixed(0)}°)`);
  // 4 — SPL spread across screen speakers
  perSeat(4, s => splSpread(screenSpk, s, rsp) ?? 0, v => `${v.toFixed(1)} dB`);
  // 5, 6 — surrounds
  perSeat(5, s => maxSurroundGap(surr, s), v => v === Infinity ? "Fewer than 2 surrounds" : `${f1(v)}°`);
  perSeat(6, s => splSpread(surr, s, rsp) ?? 0, v => `${v.toFixed(1)} dB`);
  // 7 — wides vs median angle
  const Lw = spk.find(s => s.id === "Lw"), Ls = spk.find(s => s.id === "Ls");
  if (Lw && Ls && L) {
    const mid = { x: (L.x + Ls.x) / 2, y: (L.y + Ls.y) / 2 };
    const az = p => deg(Math.atan2(p.x - rsp.x, rsp.y - p.y));
    const dev = Math.abs(az(Lw) - az(mid));
    room1(7, dev, `±${dev.toFixed(1)}° (median ${Math.abs(az(mid)).toFixed(0)}°, wide ${Math.abs(az(Lw)).toFixed(0)}°)`);
  } else out.push({ n: 7, value: null, display: "No wides", level: null, na: true });
  // 8 — upfiring
  room1(8, !!cfg.upfiring, cfg.upfiring ? "Yes (upfiring modules)" : "No (in-ceiling)");
  // 9, 10 — upper layer
  const upperRows = [...new Set(upper.map(s => Math.round(s.y)))];
  if (upper.length) {
    perSeat(9, s => maxUpperGap(upperRows, room.height, s), v => v === Infinity ? "Single upper row" : `${f1(v)}°`);
    perSeat(10, s => splSpread(upper, s, rsp) ?? 0, v => `${v.toFixed(1)} dB`);
  } else { room1(9, Infinity, "No upper layer"); room1(10, 0, "No upper layer"); }
  // 11 — surround / wide / upper zones
  const zoneIssues = [];
  for (const s of surr) {
    if (["Lrs", "Rrs"].includes(s.id)) { if (s.y <= rearY) zoneIssues.push(`${s.id} not behind the rear row`); }
    else if (["Lw", "Rw"].includes(s.id)) { if (s.y >= frontY) zoneIssues.push(`${s.id} not forward of the front row`); }
    else {
      const behind = s.wall === "rear" && s.x > Math.min(...xs) && s.x < Math.max(...xs);
      if (behind || s.y < frontY - PL.sideSurroundForwardMm) zoneIssues.push(`${s.id} outside the side-surround zone`);
    }
  }
  for (const s of upper) {
    if (s.pos === "front" && s.y > frontY) zoneIssues.push(`${s.id} behind the front of the listening area`);
    if (s.pos === "rear" && s.y < rearY) zoneIssues.push(`${s.id} forward of the rear of the listening area`);
    if (s.pos === "middle" && Math.abs(s.y - rsp.y) > PL.topMiddleBandMm) zoneIssues.push(`${s.id} more than ${PL.topMiddleBandMm} mm from the RSP line`);
  }
  if (upper.length && L && R) {
    const ux = upper.filter(s => s.id.endsWith("L"))[0], uxr = upper.filter(s => s.id.endsWith("R"))[0];
    const sp = uxr.x - ux.x;
    if (sp < areaW - 1) zoneIssues.push(`Upper L/R lines ${Math.round(sp)} mm apart, narrower than the listening area (${Math.round(areaW)} mm)`);
    if (sp > R.x - L.x + 1) zoneIssues.push("Upper L/R lines wider than front L/R");
  }
  room1(11, zoneIssues.length, zoneIssues.length ? `${zoneIssues.length}: ${zoneIssues.join("; ")}` : "0");

  // 12–14 — SPL capability at RSP from datasheets
  const cap = (s, sens, w) => sens + 10 * Math.log10(Math.max(w, 1e-3)) - db(Math.max(d3(s, rsp), 100) / 1000);
  if (screenSpk.length) {
    const v = Math.min(...screenSpk.map(s => cap(s, +cfg.screenSens, +cfg.screenPower)));
    room1(12, v, `${v.toFixed(1)} dB (${cfg.screenSens} dB/2.83 V, ${cfg.screenPower} W)`);
  }
  const others = [...surr, ...upper];
  if (others.length) {
    const v = Math.min(...others.map(s => cap(s, +cfg.otherSens, +cfg.otherPower)));
    room1(13, v, `${v.toFixed(1)} dB (${cfg.otherSens} dB/2.83 V, ${cfg.otherPower} W)`);
  }
  if (subs.length) {
    const sum = db(subs.reduce((a, s) => a + 10 ** ((+cfg.subMaxSpl - db(Math.max(d3(s, rsp), 100) / 1000)) / 20), 0));
    const gain = +cfg.roomGain || 0;
    const eff = sum + gain - (cfg.bassManaged ? PL.bassMgmtExtra : 0);
    room1(14, eff, `${eff.toFixed(1)} dB (${subs.length} × ${cfg.subMaxSpl} dB @1 m, +${gain} dB room gain${cfg.bassManaged ? ", −4 dB bass-mgmt allowance" : ""})`);
  } else room1(14, 0, "No subwoofer");
  // 15 — noise floor (design target agreed with HVAC/MEP)
  room1(15, +cfg.ncb, `NCB ${cfg.ncb} (design target)`);
  pending(16); pending(17);
  room1(18, +cfg.bassExtension, `${cfg.bassExtension} Hz (subwoofer in-room −3 dB)`);
  pending(19); pending(20); pending(21);

  // ---- roll-up ----
  for (const o of out) Object.assign(o, P[o.n]);
  const rated = out.filter(o => o.level !== null);
  const level = rated.length ? Math.min(...rated.map(o => o.level)) : 0;
  const limiting = rated.filter(o => o.level === level).map(o => o.n);
  for (const o of out) o.status = o.level === null ? "INFO" : o.level >= target ? "PASS" : o.level >= 1 ? "WARN" : "FAIL";

  // ---- additional RP22 design guidance ----
  const guide = [];
  const nSur = surr.length;
  const rec5 = scr.actual >= PL.screenSpeakerCount.wideMinDeg || (scr.actual > PL.screenSpeakerCount.narrowMaxDeg && nSur >= PL.screenSpeakerCount.surroundsFor5);
  guide.push({ name: "Number of screen speakers", value: `${screenSpk.length}`, target: rec5 ? "5 (FCL/FCR added)" : "3", ref: "§5.5.2",
    status: rec5 && screenSpk.length < 5 ? "WARN" : "PASS" });
  const maxEar = Math.max(...rows.map(r => r.riser)) + room.seating.earHeight;
  const sideZ = surr.length ? surr[0].z - maxEar : null;
  if (sideZ !== null) guide.push({ name: "Surround plane above highest ear (head clearance)", value: `${Math.round(sideZ)} mm`,
    target: `≈ ${PL.surroundHeadClearanceMm} mm, not merging with upper layer`, ref: "§5.6.3", status: sideZ >= 150 && sideZ <= 700 ? "PASS" : "WARN" });
  guide.push({ name: "Upper speaker count", value: `${upper.length}`, target: `≥ ${PL.minUpperSpeakers}`, ref: "§5.8.2",
    status: upper.length >= PL.minUpperSpeakers ? "PASS" : "WARN" });
  const ratio = room.length / room.width;
  guide.push({ name: "Length : width ratio", value: `${ratio.toFixed(2)} : 1`, target: `${PL.lengthWidthRatio[0]}–${PL.lengthWidthRatio[1]} : 1`, ref: "§7.3.1",
    status: ratio >= PL.lengthWidthRatio[0] && ratio <= PL.lengthWidthRatio[1] ? "PASS" : "WARN" });
  // modal nulls (1st–3rd order axial, length and width)
  const nulls = (D) => [D / 2, D / 4, 3 * D / 4, D / 6, 5 * D / 6];
  const hitsL = rows.map((r, i) => ({ i, d: Math.min(...nulls(room.length).map(n => Math.abs(r.distance - n))) })).filter(o => o.d < PL.modalBandMm);
  guide.push({ name: "Rows clear of length-mode nulls", value: hitsL.length ? hitsL.map(o => `Row ${o.i + 1} (${Math.round(o.d)} mm from null)`).join(", ") : "All clear",
    target: `> ${PL.modalBandMm} mm from 1st–3rd order nulls`, ref: "§4.1.5", status: hitsL.length ? "WARN" : "PASS" });
  const vol = room.width * room.length * room.height / 1e9;
  const tm = PL.rdt.k * Math.cbrt(vol / PL.rdt.refVolume);
  guide.push({ name: "Target reflection decay time (RdT)", value: `${tm.toFixed(2)} s for ${vol.toFixed(0)} m³`, target: "Tm = 0.3 (V/100)^⅓", ref: "§9.1.1.1", status: "INFO" });

  return { target, level, limiting, params: out, guide, seats: all, rsp, adjacent: adj };
}

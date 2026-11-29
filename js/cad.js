// CAD creator — builds the fold-out sheet (plan in the centre, four wall elevations folded
// out around it) as a list of drawing primitives. svg.js and dxf.js render the same list,
// so the on-screen drawing, the PDF and the DXF always match.
// Sheet units: mm, Y up. Plan: sheet (x, -y).

import { alongWall, isChaseable } from "./specs.js";

export const LAYERS = {
  WALL: { aci: 7, svg: "#1f1f1f", lw: 0.5 },
  HATCH: { aci: 8, svg: "#9a9a9a", lw: 0.13 },
  HATCH_RCC: { aci: 1, svg: "#c44536", lw: 0.13 },
  OPENING: { aci: 3, svg: "#2a9d3a", lw: 0.25 },
  SCREEN: { aci: 4, svg: "#0a9fc0", lw: 0.5 },
  SPEAKER: { aci: 5, svg: "#2346d4", lw: 0.35 },
  HEIGHT: { aci: 5, svg: "#2346d4", lw: 0.25, dash: true },
  SUB: { aci: 6, svg: "#b5179e", lw: 0.35 },
  SEAT: { aci: 30, svg: "#e07a2f", lw: 0.3 },
  RISER: { aci: 8, svg: "#6d6d6d", lw: 0.25, dash: true },
  PROJECTOR: { aci: 1, svg: "#d62828", lw: 0.35 },
  THROW: { aci: 1, svg: "#d62828", lw: 0.18 },
  VIEW: { aci: 140, svg: "#3d7be0", lw: 0.18 },
  LIGHT: { aci: 2, svg: "#c99700", lw: 0.25 },
  ACOUSTIC: { aci: 200, svg: "#8e5ac8", lw: 0.18, dash: true },
  DIM: { aci: 8, svg: "#555555", lw: 0.18 },
  TEXT: { aci: 7, svg: "#1f1f1f", lw: 0.18 },
  TITLE: { aci: 7, svg: "#1f1f1f", lw: 0.18 },
};

const f0 = v => Math.round(v).toLocaleString("en-IN");

export function buildSheet(design, project) {
  const { room, screen: scr, projector: proj, speakers, mlp } = design;
  const W = room.width, L = room.length, H = room.height;
  const T = { front: +room.walls.front.thickness, rear: +room.walls.rear.thickness,
    left: +room.walls.left.thickness, right: +room.walls.right.thickness };
  const P = [];
  const line = (a, b, layer) => P.push({ t: "line", a, b, layer });
  const poly = (pts, layer, closed = false) => P.push({ t: "poly", pts, layer, closed });
  const rect = (x, y, w, h, layer) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], layer, true);
  const circle = (c, r, layer) => P.push({ t: "circle", c, r, layer });
  const text = (p, s, h, layer = "TEXT", anchor = "middle", rot = 0) => P.push({ t: "text", p, s: String(s), h, layer, anchor, rot });
  const dim = (a, b, off, label, h = 110) => {
    // aligned dimension a->b, offset perpendicular by `off`
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * off, ny = dx / len * off;
    const A = [a[0] + nx, a[1] + ny], B = [b[0] + nx, b[1] + ny];
    line(a, A, "DIM"); line(b, B, "DIM"); line(A, B, "DIM");
    const tk = 60, ux = dx / len, uy = dy / len;
    for (const p of [A, B]) line([p[0] - (ux + uy) * tk, p[1] - (uy - ux) * tk], [p[0] + (ux + uy) * tk, p[1] + (uy - ux) * tk], "DIM");
    const rot = Math.atan2(dy, dx) * 180 / Math.PI;
    const r = rot > 90 || rot <= -90 ? rot + 180 : rot;
    const k = (Math.sign(off) || 1) * 90 / len;
    text([(A[0] + B[0]) / 2 - dy * k, (A[1] + B[1]) / 2 + dx * k], label ?? f0(len), h, "DIM", "middle", r);
  };
  const hatch = (x0, y0, x1, y1, rcc) => {
    const layer = rcc ? "HATCH_RCC" : "HATCH";
    const sp = rcc ? 90 : 120;
    const dirs = rcc ? [1, -1] : [1];
    for (const d of dirs) {
      const w = x1 - x0, h = y1 - y0;
      for (let c = -h; c < w; c += sp) {
        // line x = x0 + c + t, y = y0 + t (d=1) or y = y1 - t (d=-1)
        const t0 = Math.max(0, -c), t1 = Math.min(h, w - c);
        if (t1 <= t0) continue;
        const pa = [x0 + c + t0, d > 0 ? y0 + t0 : y1 - t0];
        const pb = [x0 + c + t1, d > 0 ? y0 + t1 : y1 - t1];
        line(pa, pb, layer);
      }
    }
  };

  // ---------- PLAN ----------
  const wallStrip = (wall) => {
    const t = T[wall], rcc = !isChaseable(room, wall);
    const ops = room.openings.filter(o => o.wall === wall).sort((a, b) => a.offset - b.offset);
    const len = wall === "front" || wall === "rear" ? W : L;
    const ext0 = wall === "front" || wall === "rear" ? -T.left : 0;
    const ext1 = wall === "front" || wall === "rear" ? len + T.right : len;
    const segs = []; let s = ext0;
    for (const o of ops) { if (o.offset > s) segs.push([s, o.offset]); s = Math.max(s, o.offset + o.width); }
    if (s < ext1) segs.push([s, ext1]);
    for (const [a, b] of segs) {
      let x0, y0, x1, y1;
      if (wall === "front") { x0 = a; x1 = b; y0 = 0; y1 = t; }
      if (wall === "rear") { x0 = a; x1 = b; y0 = -L - t; y1 = -L; }
      if (wall === "left") { x0 = -t; x1 = 0; y0 = -b; y1 = -a; }
      if (wall === "right") { x0 = W; x1 = W + t; y0 = -b; y1 = -a; }
      rect(x0, y0, x1 - x0, y1 - y0, "WALL");
      hatch(x0, y0, x1, y1, rcc);
    }
    for (const o of ops) {
      // door leaf + swing (doors) or glazing line (windows)
      if (wall === "rear" || wall === "front") {
        const yIn = wall === "rear" ? -L : 0, dir = wall === "rear" ? 1 : -1;
        if (o.kind === "door") {
          line([o.offset, yIn], [o.offset, yIn + dir * o.width], "OPENING");
          const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; pts.push([o.offset + Math.sin(a) * o.width, yIn + dir * Math.cos(a) * o.width]); }
          poly(pts, "OPENING");
        } else line([o.offset, yIn - dir * t / 2], [o.offset + o.width, yIn - dir * t / 2], "OPENING");
      } else {
        const xIn = wall === "left" ? 0 : W, dir = wall === "left" ? 1 : -1;
        if (o.kind === "door") {
          line([xIn, -o.offset], [xIn + dir * o.width, -o.offset], "OPENING");
          const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; pts.push([xIn + dir * Math.cos(a) * o.width, -o.offset - Math.sin(a) * o.width]); }
          poly(pts, "OPENING");
        } else line([xIn - dir * t / 2, -o.offset], [xIn - dir * t / 2, -o.offset - o.width], "OPENING");
      }
      const lp = wall === "front" ? [o.offset + o.width / 2, t + 160] : wall === "rear" ? [o.offset + o.width / 2, -L - t - 220]
        : wall === "left" ? [-t - 160, -o.offset - o.width / 2] : [W + t + 160, -o.offset - o.width / 2];
      text(lp, o.label || o.kind, 90, "OPENING", wall === "left" ? "end" : wall === "right" ? "start" : "middle");
    }
  };
  ["front", "rear", "left", "right"].forEach(wallStrip);

  // star ceiling zone
  const lights = project.catalogues?.lights || {};
  if (lights.starCeiling) {
    rect(600, -L + 600, W - 1200, L - 1200 - 600, "LIGHT");
    text([W / 2, -L + 750], "Fibre-optic star ceiling (above)", 90, "LIGHT");
  }
  // screen
  line([scr.x0, -120], [scr.x1, -120], "SCREEN");
  line([scr.x0, -60], [scr.x1, -60], "SCREEN");
  text([W / 2, -600], `Screen ${f0(scr.width)} × ${f0(scr.height)} (${scr.diagIn.toFixed(0)}") ${project.screen.aspect}:1`, 110, "SCREEN");
  // risers + seats
  const rows = room.seating.rows, sw = room.seating.seatWidth, sd = room.seating.seatDepth;
  rows.forEach((r, i) => {
    const yFront = r.distance - sd * 0.75, yBack = r.distance + sd * 0.25;
    if (r.riser > 0) {
      const riserFront = yFront - 250;
      const riserBack = i < rows.length - 1 ? rows[i + 1].distance - sd * 0.75 - 250 : L;
      rect(150, -riserBack, W - 300, riserBack - riserFront, "RISER");
      if (lights.stepLights) for (const x of [300, W - 300]) circle([x, -riserFront - 60], 40, "LIGHT");
    }
    const x0 = W / 2 - (r.seats * sw) / 2;
    for (let k = 0; k < r.seats; k++) {
      const sx = x0 + k * sw + 30;
      rect(sx, -yBack, sw - 60, yBack - yFront, "SEAT");
      rect(sx + 60, -yBack, sw - 180, sd * 0.22, "SEAT"); // headrest/back
    }
    text([W / 2, -yFront + 230], `Row ${i + 1} · MLP line @${f0(r.distance)}${r.riser > 0 ? ` · riser +${f0(r.riser)}` : ""}`, 90, "SEAT");
  });
  text([W / 2, -(rows[rows.length - 1].distance + sd * 0.25 + 220)], project.catalogues?.recliner?.name || "Recliners", 90, "SEAT");
  // MLP
  line([mlp.x - 150, -mlp.y], [mlp.x + 150, -mlp.y], "VIEW"); line([mlp.x, -mlp.y - 150], [mlp.x, -mlp.y + 150], "VIEW");
  circle([mlp.x, -mlp.y], 70, "VIEW");
  // viewing angle lines
  line([mlp.x, -mlp.y], [scr.x0, -120], "VIEW"); line([mlp.x, -mlp.y], [scr.x1, -120], "VIEW");
  text([mlp.x + 380, -mlp.y + 520], `${scr.actual.toFixed(1)}° view (${project.screen.standard})`, 100, "VIEW", "start");
  // projector + throw
  rect(proj.x - 225, -proj.y - 250, 450, 500, "PROJECTOR");
  line([proj.x, -proj.y + 250], [scr.x0, -120], "THROW"); line([proj.x, -proj.y + 250], [scr.x1, -120], "THROW");
  text([proj.x + 330, -proj.y], `Projector – throw ${f0(proj.throw)} (lens ${f0(proj.tmin)}–${f0(proj.tmax)})`, 90, "PROJECTOR", "start");
  // speakers
  for (const s of speakers) {
    const X = s.x, Y = -s.y;
    if (s.kind === "height") { circle([X, Y], 140, "HEIGHT"); text([X, Y - 260], s.id, 100, "SPEAKER"); continue; }
    if (s.kind === "sub") { rect(X - 230, Y - 230, 460, 460, "SUB"); line([X - 230, Y - 230], [X + 230, Y + 230], "SUB"); text([X, Y - 360], s.id, 100, "SUB"); continue; }
    const vertical = s.wall === "left" || s.wall === "right";
    const w = vertical ? 160 : 260, h = vertical ? 260 : 160;
    const cx = s.wall === "left" ? X + 80 : s.wall === "right" ? X - 80 : X;
    const cy = s.wall === "front" ? Y - 80 : s.wall === "rear" ? Y + 80 : Y;
    rect(cx - w / 2, cy - h / 2, w, h, "SPEAKER");
    const lp = s.wall === "left" ? [cx + 170, cy - 35] : s.wall === "right" ? [cx - 170, cy - 35] : [cx, cy - 260];
    text(lp, s.id, 100, "SPEAKER", s.wall === "left" ? "start" : s.wall === "right" ? "end" : "middle");
  }
  // wall lights on side walls
  const nWL = +lights.wallLights || 0;
  const wl = [];
  for (let i = 0; i < nWL; i++) {
    const side = i % 2 === 0 ? "left" : "right", k = Math.floor(i / 2), per = Math.ceil(nWL / 2);
    const y = 1800 + (L - 2800) * (per === 1 ? 0.5 : k / (per - 1));
    wl.push({ side, y });
    circle([side === "left" ? 90 : W - 90, -y], 60, "LIGHT");
  }
  // room label + dims
  const ly = -Math.max(1300, (rows[0].distance - sd * 0.75) * 0.45);
  text([W / 2, ly], (project.project.name || "Media room").toUpperCase(), 200, "TEXT");
  text([W / 2, ly - 240], `${f0(W)} × ${f0(L)} mm · ceiling ${f0(H)} mm`, 110, "TEXT");
  if (project.catalogues?.carpet?.name) text([W / 2, ly - 420], project.catalogues.carpet.name, 90, "TEXT");

  // ---------- ELEVATIONS (fold-out) ----------
  const GAP = 700;
  const maps = {
    front: (s, z) => [s, T.front + GAP + z],
    rear: (s, z) => [s, -L - T.rear - GAP - H + z], // floor at the bottom so it reads upright
    left: (s, z) => [-T.left - GAP - z, -s],
    right: (s, z) => [W + T.right + GAP + z, -s],
  };
  const titles = { front: "FRONT ELEVATION – SCREEN WALL", rear: "REAR ELEVATION", left: "LEFT ELEVATION", right: "RIGHT ELEVATION" };
  for (const wall of ["front", "rear", "left", "right"]) {
    const M = maps[wall], len = wall === "front" || wall === "rear" ? W : L;
    const R = (s0, z0, s1, z1, layer) => poly([M(s0, z0), M(s1, z0), M(s1, z1), M(s0, z1)], layer, true);
    R(0, 0, len, H, "WALL");
    line(M(0, 0), M(len, 0), "WALL");
    const tp = M(len / 2, H + 220);
    text(wall === "left" ? [tp[0] - 100, -L / 2] : wall === "right" ? [tp[0] + 100, -L / 2] : tp,
      `${titles[wall]} · ${room.walls[wall].material} ${f0(T[wall])} thk`, 130, "TITLE",
      "middle", wall === "left" || wall === "right" ? 90 : 0);
    // acoustic panel zone on side + rear walls
    if (wall !== "front") {
      R(150, 300, len - 150, H - 300, "ACOUSTIC");
      const ap = M(len / 2, H - 450);
      text(ap, `Acoustic panels – ${project.catalogues?.upholstery?.name || "fabric"}`, 90, "ACOUSTIC", "middle", wall === "left" || wall === "right" ? 90 : 0);
    }
    for (const o of room.openings.filter(o => o.wall === wall)) {
      R(o.offset, o.sill, o.offset + o.width, o.sill + o.height, "OPENING");
      const c = M(o.offset + o.width / 2, o.sill + o.height / 2);
      text(c, o.label || o.kind, 90, "OPENING", "middle", wall === "left" || wall === "right" ? 90 : 0);
    }
    for (const s of speakers.filter(s => s.wall === wall)) {
      const a = alongWall(room, wall, s);
      if (s.kind === "sub") { R(a - 230, 0, a + 230, 560, "SUB"); const c = M(a, 280); text(c, s.id, 90, "SUB"); continue; }
      R(a - 120, s.z - 170, a + 120, s.z + 170, "SPEAKER");
      const c = M(a, s.z + 260); text(c, `${s.id} @${f0(s.z)}`, 85, "SPEAKER");
    }
    if (wall === "front") {
      R(scr.x0, scr.z0, scr.x1, scr.z1, "SCREEN");
      text(M(W / 2, scr.z0 - 180), `Screen ${f0(scr.width)} × ${f0(scr.height)} · bottom @${f0(scr.z0)}`, 100, "SCREEN");
    }
    if (wall === "left" || wall === "right") {
      // risers profile
      rows.forEach((r, i) => {
        if (r.riser <= 0) return;
        const yFront = r.distance - sd * 0.75 - 250;
        const yBack = i < rows.length - 1 ? rows[i + 1].distance - sd * 0.75 - 250 : L;
        poly([M(yFront, 0), M(yFront, r.riser), M(yBack, r.riser), M(yBack, 0)], "RISER");
      });
      // seat side profiles (reclined)
      rows.forEach(r => {
        const y0 = r.distance - sd * 0.75, base = r.riser;
        poly([M(y0, base + 300), M(y0 + sd * 0.55, base + 420), M(r.distance + sd * 0.1, base + 450),
          M(r.distance + sd * 0.25, base + 1000), M(r.distance + sd * 0.05, base + 1100), M(r.distance - 80, base + 520),
          M(y0 + sd * 0.55, base + 470), M(y0, base + 360)], "SEAT", true);
        line(M(y0 + 200, base), M(y0 + 200, base + 300), "SEAT"); line(M(r.distance, base), M(r.distance, base + 420), "SEAT");
      });
      // screen edge, projector, heights
      line(M(60, scr.z0), M(60, scr.z1), "SCREEN");
      R(proj.y - 250, H - 420, proj.y + 250, H - 120, "PROJECTOR");
      for (const s of speakers.filter(s => s.kind === "height" && s.id.endsWith(wall === "left" ? "L" : "R"))) R(s.y - 140, H - 90, s.y + 140, H, "HEIGHT");
      for (const l of wl.filter(l => l.side === wall)) { circle(M(l.y, 1800), 70, "LIGHT"); }
      if (wall === "left" && rows.length > 1) {
        const b = rows[rows.length - 1];
        const eye = [b.distance, b.riser + room.seating.earHeight + 100];
        line(M(eye[0], eye[1]), M(60, scr.z0), "VIEW");
        line(M(eye[0], eye[1]), M(60, scr.z1), "VIEW");
      }
      dim(M(0, 0), M(len, 0), wall === "left" ? 350 : -350, f0(len));
    } else {
      dim(M(0, 0), M(len, 0), -350, f0(len));
    }
    dim(M(0, 0), M(0, H), wall === "left" ? -350 : 350, f0(H));
  }

  // notes block (DXF users get the key numbers without the PDF)
  const nx = -T.left - GAP - H, ny = -L - T.rear - GAP - 300;
  const notes = [
    `${project.project.name} – ${project.project.client}`,
    `Layout: ${project.audioLayout} · Screen: ${f0(scr.width)} × ${f0(scr.height)} (${scr.diagIn.toFixed(0)}")`,
    `Viewing angle ${scr.actual.toFixed(1)}° (${project.screen.standard}) · Throw ${f0(proj.throw)}`,
    `Units: mm · Drawing ${project.project.drawingNo} ${project.project.revision}`,
  ];
  notes.forEach((n, i) => text([nx, ny - i * 160], n, 90, "TEXT", "start"));

  return P;
}

export function bounds(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (p) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); };
  for (const e of P) {
    if (e.t === "line") { add(e.a); add(e.b); }
    else if (e.t === "poly") e.pts.forEach(add);
    else if (e.t === "circle") { add([e.c[0] - e.r, e.c[1] - e.r]); add([e.c[0] + e.r, e.c[1] + e.r]); }
    else if (e.t === "text") {
      const w = e.s.length * e.h * 0.55;
      const xa = e.anchor === "start" ? e.p[0] : e.anchor === "end" ? e.p[0] - w : e.p[0] - w / 2;
      if (e.rot) add(e.p); else { add([xa, e.p[1] - e.h]); add([xa + w, e.p[1] + e.h]); }
    }
  }
  return { x0, y0, x1, y1 };
}

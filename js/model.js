// Room model + brief. One JSON object; every engine reads it. Units: mm.

export function defaultProject() {
  return {
    version: 1,
    project: {
      name: "Media room", client: "Sample client", site: "Hyderabad",
      drawingNo: "AW-HT-001", revision: "R0", designer: "Awicon Technologies LLP",
      floorLevel: "+7.850 m SSL", date: new Date().toISOString().slice(0, 10),
    },
    room: { width: 4900, length: 9200, height: 3000 },
    walls: {
      front: { thickness: 230, material: "Brick" },
      rear: { thickness: 230, material: "Brick" },
      left: { thickness: 150, material: "AAC block" },
      right: { thickness: 200, material: "RCC" },
    },
    openings: [
      { wall: "rear", kind: "door", label: "Entry door", offset: 3700, width: 900, height: 2100, sill: 0 },
    ],
    seating: {
      rows: [
        { distance: 4300, seats: 4, riser: 0 },
        { distance: 6400, seats: 4, riser: 450 },
      ],
      seatWidth: 800, seatDepth: 1750, earHeight: 1050, mlpRow: 0,
    },
    screen: { aspect: 2.35, standard: "THX", bottomHeight: 600, maxWidth: 0 },
    projector: { model: "Projector", throwMin: 1.4, throwMax: 2.8 },
    audioLayout: "7.2.4",
    rp22: {
      targetLevel: 2, frontLR: "screen", upfiring: false, ncb: 22,
      screenSens: 92, screenPower: 400, otherSens: 90, otherPower: 200,
      subMaxSpl: 120, roomGain: 6, bassManaged: true, bassExtension: 20,
    },
    catalogues: {
      upholstery: { name: "Acoustic fabric – Charcoal", color: "#3b3f46" },
      recliner: { name: "Recliner – Leather, Tan", color: "#8a5a3c" },
      carpet: { name: "Carpet – Deep red", color: "#5a1f24" },
      lights: { fixture: "Wall sconce – warm 2700K", starCeiling: true, wallLights: 6, stepLights: true },
    },
  };
}

// Flatten to the shape the specs engine expects.
export function toRoom(p) {
  return {
    width: +p.room.width, length: +p.room.length, height: +p.room.height,
    walls: p.walls, openings: p.openings.map(o => ({ ...o, offset: +o.offset, width: +o.width, height: +o.height, sill: +o.sill })),
    seating: {
      ...p.seating,
      rows: p.seating.rows.map(r => ({ distance: +r.distance, seats: +r.seats, riser: +r.riser })),
      seatWidth: +p.seating.seatWidth, seatDepth: +p.seating.seatDepth, earHeight: +p.seating.earHeight,
      mlpRow: +p.seating.mlpRow || 0,
    },
    screen: { ...p.screen, aspect: +p.screen.aspect, bottomHeight: +p.screen.bottomHeight, maxWidth: +p.screen.maxWidth || 0 },
    projector: { ...p.projector, throwMin: +p.projector.throwMin, throwMax: +p.projector.throwMax },
    audioLayout: p.audioLayout,
    frontLR: p.rp22?.frontLR || "screen",
    rp22: { ...defaultProject().rp22, ...(p.rp22 || {}) },
  };
}

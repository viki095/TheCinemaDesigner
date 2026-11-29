// CEDIA/CTA-RP22 Immersive Audio Design Recommended Practice, v1.0 (August 2023).
// Rules extracted for TheCinemaDesigner specs engine. Values are the published
// Performance Level thresholds; text is paraphrased. Clause / page refs point to the source PDF.
// The PDF itself is licensed to Awicon and is NOT stored in this repository.

export const SOURCE = {
  id: "rp22",
  title: "CEDIA/CTA-RP22 Immersive Audio Design",
  edition: "v1.0, August 2023",
  pages: 144,
};

// Each parameter: values for Level 1..4 (null = N/A, no requirement at that level).
// dir: "max" → design value must be <= threshold; "min" → >= threshold; "bool" → allowed flag.
export const PARAMS = [
  { n: 1, group: "Spatial resolution", name: "Listening area to room walls (dsw, dbw)", unit: "m", dir: "min", strict: true,
    min: [0.5, 0.8, 1.2, 1.5], scope: "Seat", ref: "§4.1.4 · p.42" },
  { n: 2, group: "Spatial resolution", name: "Discrete rendered speakers (excl. subs)", unit: "speakers", dir: "min",
    min: [5, 11, 15, 15], scope: "Room", ref: "§5.4 · p.51", note: "Auro-3D-specific rooms: 13 at Levels 3–4" },
  { n: 3, group: "Spatial resolution", name: "Screen wall speakers outside recommended zone", unit: "speakers", dir: "max",
    max: [0, 0, 0, 0], scope: "Room", ref: "§5.5 · p.54" },
  { n: 4, group: "Spatial resolution", name: "Max SPL difference between screen wall speakers", unit: "dB", dir: "max",
    max: [6, 5, 4, 2], scope: "Seat", ref: "§5.5.4 · p.54", note: "Normalised to RSP, anechoic propagation loss" },
  { n: 5, group: "Spatial resolution", name: "Max horizontal angle between adjacent surrounds", unit: "°", dir: "max",
    max: [null, 80, 60, 50], scope: "Seat", ref: "§5.6.2.1 · p.58" },
  { n: 6, group: "Spatial resolution", name: "Max SPL difference between surround speakers", unit: "dB", dir: "max",
    max: [10, 6, 4, 2], scope: "Seat", ref: "§5.6.2.1 · p.58" },
  { n: 7, group: "Spatial resolution", name: "Wide speakers deviation from median angle", unit: "± °", dir: "max",
    max: [10, 7, 5, 2], scope: "Room", ref: "§5.7 · p.61" },
  { n: 8, group: "Spatial resolution", name: "Upfiring / elevation speakers allowed", unit: "yes/no", dir: "bool",
    allowed: [true, true, false, false], scope: "Room", ref: "§5.8.2 · p.63" },
  { n: 9, group: "Spatial resolution", name: "Max vertical angle between adjacent upper rows", unit: "°", dir: "max",
    max: [null, 80, 60, 50], scope: "Seat", ref: "§5.8.2 · p.63" },
  { n: 10, group: "Spatial resolution", name: "Max SPL difference between upper speakers", unit: "dB", dir: "max",
    max: [12, 8, 5, 2], scope: "Seat", ref: "§5.8.2 · p.63" },
  { n: 11, group: "Spatial resolution", name: "Surround / wide / upper speakers outside zones", unit: "speakers", dir: "max",
    max: [null, 0, 0, 0], scope: "Room", ref: "§5.9.3 · p.68" },
  { n: 12, group: "Dynamics", name: "Screen speakers SPL capability at RSP", unit: "dB(C)", dir: "min",
    min: [99, 102, 105, 108], rec: [102, 105, 108, 111], scope: "Room", ref: "§6.1.4 · p.74" },
  { n: 13, group: "Dynamics", name: "Non-screen speakers SPL capability at RSP", unit: "dB(C)", dir: "min",
    min: [96, 99, 102, 105], rec: [99, 102, 105, 108], scope: "Room", ref: "§6.1.4 · p.74" },
  { n: 14, group: "Dynamics", name: "LFE total SPL capability at RSP", unit: "dB(C)", dir: "min",
    min: [109, 112, 115, 118], rec: [114, 117, 120, 123], scope: "Room", ref: "§6.1.4 · p.74" },
  { n: 15, group: "Dynamics", name: "Background noise floor (all systems on)", unit: "NCB", dir: "max",
    max: [35, 26, 22, 18], rec: [26, 22, 18, 15], scope: "Room", ref: "§8.5 · p.93" },
  { n: 16, group: "Timbre", name: "Seat-to-seat FR variance, screen speakers (500 Hz–16 kHz)", unit: "± dB", dir: "max",
    max: [5, 3, 1.5, 1.5], scope: "Seat", ref: "§5.5.4 · p.54", needs: "off-axis datasheets / measurement" },
  { n: 17, group: "Timbre", name: "Seat-to-seat FR variance, wide/surround/upper", unit: "± dB", dir: "max",
    max: [null, null, 3, 1.5], scope: "Seat", ref: "§5.9.3 · p.68", needs: "off-axis datasheets / measurement" },
  { n: 18, group: "Timbre", name: "In-room bass extension (−3 dB)", unit: "Hz", dir: "max",
    max: [35, 30, 20, 18], rec: [30, 25, 18, 15], scope: "Room", ref: "§7.5 · p.84" },
  { n: 19, group: "Timbre", name: "FR below transition frequency vs target at RSP", unit: "± dB", dir: "max",
    max: [5, 4, 3, 2], scope: "Seat", ref: "§7.5 · p.84", needs: "commissioning measurement" },
  { n: 20, group: "Timbre", name: "Seat-to-seat FR below transition frequency", unit: "± dB", dir: "max",
    max: [null, 4, 3, 2], scope: "Seat", ref: "§7.5 · p.84", needs: "commissioning measurement" },
  { n: 21, group: "Timbre", name: "Early reflections vs direct sound (0–15 ms, 1–8 kHz)", unit: "dB", dir: "max",
    max: [null, -8, -10, -12], scope: "Room", ref: "§9.2.2 · p.98", needs: "acoustics module / measurement" },
];

export const LEVELS = {
  1: "Minimum performance to convey basic artistic intent",
  2: "More accurately conveys artistic intent",
  3: "Meets or exceeds reference commercial cinema",
  4: "Maximum achievable performance",
};

// Placement and design rules (paraphrased) used by the specs engine.
export const PLACEMENT = {
  screenSpeakerCount: { narrowMaxDeg: 40, wideMinDeg: 70, surroundsFor3: 8, surroundsFor5: 10, ref: "§5.5.2 · p.52" },
  screenSpeakerVertical: { band: [1 / 3, 2 / 3], ref: "§5.5.3 · p.53" },   // acoustic centres in middle third of screen height
  screenAngleMatchDeg: 10,                                                   // FL–FR angle should match screen visual angle (§5.5.1)
  sideSurroundForwardMm: 500, ref_side: "§5.6.1 · p.55",                    // side zone may extend 500 mm forward of front row
  surroundHeadClearanceMm: 300, ref_head: "§5.6.3 · p.58",                  // typical rise of surround plane above listening plane
  topMiddleBandMm: 500, ref_upper: "§5.8.1 · p.62",                         // top middle band centred on RSP ±500 mm
  minUpperSpeakers: 4,                                                       // §5.8.2 general guideline
  modalBandMm: 450, ref_modes: "§4.1.5, §7.2 · p.42, 77",                   // keep heads out of low-order axial nulls
  lengthWidthRatio: [1.15, 1.45], ref_ratio: "§7.3.1 · p.80",
  rdt: { k: 0.3, refVolume: 100, ref: "§9.1.1.1 · p.96" },                  // Tm = 0.3 (V/100)^(1/3) s
  rt60Guideline: [0.2, 0.5],
  lfeOverMains: 10, bassMgmtExtra: 4, ref_spl: "§6.1.4.2 · p.75",
};

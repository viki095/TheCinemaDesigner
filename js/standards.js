// Standards library — Awicon's reading list for the specs engine.
// status: "loaded"  → rules extracted into js/rules/<id>.js and used by the checks
//         "partial" → some values built in from general published guidance, PDF not yet loaded
//         "awaiting"→ PDF not yet supplied
// Standards PDFs are licensed documents: keep them out of the (public) repository.
import * as RP22 from "./rules/rp22.js";

export const LIBRARY = [
  { id: "rp22", doc: "CEDIA/CTA-RP22", title: "Immersive Audio Design", priority: "Essential", dept: "Audio design",
    status: "loaded", edition: RP22.SOURCE.edition, drives: "Performance Levels 1–4, speaker zones, SPL, noise, bass, RdT",
    rules: RP22.PARAMS.length },
  { id: "dolby-atmos-install", doc: "Dolby Atmos Installation Guidelines", title: "Home theater installation", priority: "Essential",
    dept: "Audio design", status: "partial", drives: "Bed azimuths and height elevation ranges (built-in, to verify)" },
  { id: "ceb23", doc: "CTA/CEDIA-CEB23-B", title: "Home Theater Video Design", priority: "Essential", dept: "Video design",
    status: "partial", drives: "Screen size, viewing angle, sightlines (THX/SMPTE values built-in, to verify)" },
  { id: "dolby-layouts", doc: "Dolby Speaker Layouts", title: "Speaker setup reference", priority: "Essential", dept: "CAD design",
    status: "partial", drives: "Layout options 5.1.2 … 9.4.6 and speaker positions" },
  { id: "ceb24", doc: "CTA/CEDIA-CEB24-A", title: "HVAC and MEP for home theaters", priority: "High", dept: "HVAC and MEP",
    status: "awaiting", drives: "HVAC noise, airflow, electrical — feeds RP22 noise floor (param 15)" },
  { id: "rp28", doc: "CEDIA RP28", title: "AV infrastructure", priority: "High", dept: "AV infrastructure",
    status: "awaiting", drives: "Cabling, conduit, rack and chasing schedule" },
  { id: "dardt", doc: "Dolby DARDT", title: "Dolby Atmos Room Design Tool", priority: "High", dept: "Engineering",
    status: "awaiting", drives: "Cross-check speaker positions and coverage" },
  { id: "cta2034", doc: "ANSI/CTA-2034-B", title: "Speaker measurement (spinorama)", priority: "Advanced", dept: "Speaker selection",
    status: "awaiting", drives: "Speaker datasheet SPL / directivity → RP22 params 12–13, 16–17" },
  { id: "dolby-mix", doc: "Dolby Mix Room Guidelines", title: "Mix room acoustics", priority: "Supplementary", dept: "Acoustics",
    status: "awaiting", drives: "Acoustic treatment, reflections (RP22 param 21)" },
  { id: "bs2051", doc: "ITU-R BS.2051-3", title: "Advanced sound system for programme production", priority: "Supplementary",
    dept: "Audio engineering", status: "awaiting", drives: "Reference speaker angles for channel layouts" },
];

export const RULESETS = { rp22: RP22 };

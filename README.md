# TheCinemaDesigner – AwiconTech

A browser-based home cinema design tool by **Awicon Technologies LLP**. You enter a room (from a sketch, from annotated photos or from a LiDAR scan) plus the client brief. The tool sizes the screen and projector, places the speakers, checks the design against THX/SMPTE and Dolby guidance, and produces:

| Output | Format | Opens in |
|---|---|---|
| **CAD layout**: plan with four fold-out wall elevations | DXF (R12), SVG | AutoCAD, QCAD, LibreCAD, D-Tools CAD |
| **PDF layout**: A3 sheet with title block, design report, SLD | PDF | Any PDF viewer |
| **3D render / VR**: walk-through, seat view, Meta Quest VR | GLB, PNG | Blender, Twinmotion, browser, Quest browser |
| **SLD**: signal-flow single-line diagram | SVG | Visio (File › Open), D-Tools Visio pages |
| **Reports**: compliance checks, site warnings, chasing schedule, device list | CSV | Excel, D-Tools import |

![Pipeline](docs/pipeline-dark.png)

## How it works

```
Inputs                       Design core                                  Outputs
──────                       ───────────                                  ───────
Sketch / photos / LiDAR  ─►  Room model + brief (walls, RCC, openings,  ─► CAD layout (DXF/SVG)
Equipment BoM (D-Tools)      seats, catalogues)                           PDF layout (A3 + title block)
Design brief + catalogues    Specs engine (THX/SMPTE, Dolby, RP22*)        3D render / VR (GLB)
                             Creation engine (CAD, PDF, 3D, SLD)           SLD (SVG for Visio)
                             ↻ check, fix, re-check                       Reports + device list (CSV)
```

All dimensions are in **mm**. Plan coordinates: x runs from the left wall to the right wall (as seen from the seats, facing the screen), y runs from the screen wall to the rear wall, and z is height above finished floor.

## Run it

It's a static site with no build step and no server code. All libraries are in `vendor/`.

- **GitHub Pages:** Settings › Pages › Deploy from branch › `main` / root. VR only works over HTTPS, which Pages provides.
- **Locally:** `python -m http.server 8000` in this folder, then open http://localhost:8000. Opening `index.html` directly from disk won't work, because browsers block ES modules on `file://`.

Projects save as `*.cinema.json` (**Save project** / **Open project**). The browser also autosaves the last project. A sample project is in `samples/`.

## Project structure

```
index.html          app shell
css/app.css         UI styling
js/model.js         room model + brief (default/sample project)
js/specs.js         specs engine: screen sizing, projector throw, Dolby placement, checks, chasing
js/standards.js     standards library: Awicon reading list, status of each document
js/rules/rp22.js    CEDIA/CTA-RP22 rules (21 Performance Level parameters + placement rules, with clause refs)
js/rp22.js          RP22 module: predicts the room Performance Level 1–4 from geometry + datasheets
js/cad.js           CAD creator: plan + fold-out elevations as drawing primitives (layers)
js/render.js        primitives → SVG and DXF
js/pdf.js           A3 PDF: drawing + title block, design report, SLD (jsPDF + svg2pdf)
js/sld.js           single-line diagram (SVG)
js/report.js        compliance / chasing / D-Tools device list tables and CSV
js/view3d.js        three.js room, LiDAR import (OBJ/GLB/GLTF/USDZ), GLB export, WebXR
vendor/             three.js r160, jsPDF, jspdf-autotable, svg2pdf.js, JSZip
samples/            sample project + generated DXF and PDF
docs/               pipeline diagrams, screenshots
```

### DXF layers

`WALL, HATCH, HATCH_RCC, OPENING, SCREEN, SPEAKER, HEIGHT, SUB, SEAT, RISER, PROJECTOR, THROW, VIEW, LIGHT, ACOUSTIC, DIM, TEXT, TITLE`

## What the checks cover today

- **THX / SMPTE:** viewing angle at the MLP (THX 40°, SMPTE 30°), screen size, sightline from each row over the row in front (with the riser increase needed), projector throw against the lens range.
- **Seating:** row spacing against the reclined depth, recline clearance at the rear wall, row width against the aisles.
- **Dolby:** bed speaker azimuths and height-speaker elevation angles against the published ranges. The ranges are built in from published guidance, so verify them against the current Dolby installation guidelines before issuing drawings.
- **Site:** speakers clashing with doors or windows, and RCC/Mivan walls flagged as **no chasing**. The chasing schedule tells the civil contractor what to cut.
- **CEDIA/CTA-RP22 (v1.0, Aug 2023), loaded:** predicts the room Performance Level 1–4 (RSP + adjacent seat, per §3.2.2) against a target level. It evaluates parameters 1–15 and 18: wall distances, discrete speaker count, screen-speaker zone, SPL spread between speakers at every seat, surround and upper-row angles, wide median angle, upfiring, speaker zones, SPL capability from datasheets (inverse-square), LFE, noise floor and bass extension. Parameters 16, 17 and 19–21 stay pending until off-axis data or measurements are available. It also gives design guidance: number of screen speakers, surround head clearance, length:width ratio, seats in modal nulls, and the RdT target.
- **Placement follows RP22:** front L/R at the screen edges (or Dolby ±26°), wides at the median angle, upper front/back rows outside the listening area, and the surround plane about 300 mm above the highest ear.

## Standards library

The **Standards** tab lists Awicon's reading list (priority and department), shows which documents are loaded, and shows the full RP22 scorecard (CSV export). To add a document, upload the PDF to Claude: its rules are extracted into `js/rules/<id>.js` with clause and page references, and wired into `js/specs.js`. **Standards PDFs are licensed: keep them out of this repository.**

## Roadmap

1. **Next standards:** Dolby Atmos Installation Guidelines, CEB23-B and Dolby Speaker Layouts (replace the built-in values), then CEB24-A, RP28, DARDT, CTA-2034-B.
2. **Acoustics module:** room modes, sub placement and an acoustic treatment layout, with fabric/carpet absorption taken from the catalogues.
3. **D-Tools BoM import:** read the D-Tools export to pick real models (speakers, projector lens, screen) instead of generic items, and map the device CSV to Awicon's D-Tools import template.
4. **Awicon CAD standards:** load Awicon's title block DWG/DXF plus layer, linetype and hatch standards.
5. **Catalogue library:** recliner, fabric, carpet and fixture catalogues with real dimensions, materials and textures (link to the `recliner-catalogue` repo).
6. **Renders:** a Blender script that takes the GLB and renders photoreal stills, plus a Twinmotion import preset.
7. **Visio:** native `.vsdx` export with D-Tools shape data.

---
© Awicon Technologies LLP. Third-party libraries in `vendor/` keep their own licences (three.js MIT, jsPDF MIT, svg2pdf.js MIT, jspdf-autotable MIT, JSZip MIT/GPLv3 dual).

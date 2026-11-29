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
- **CEDIA/CTA-RP22** and **acoustics** appear as *pending*. See the roadmap.

## Roadmap

1. **CEDIA RP22 module:** seat-by-seat SPL, bass and coverage against the target RP22 level, using speaker datasheets. Needs Awicon's RP22 copy plus datasheets.
2. **Acoustics module:** room modes, sub placement and an acoustic treatment layout, with fabric/carpet absorption taken from the catalogues.
3. **D-Tools BoM import:** read the D-Tools export to pick real models (speakers, projector lens, screen) instead of generic items, and map the device CSV to Awicon's D-Tools import template.
4. **Awicon CAD standards:** load Awicon's title block DWG/DXF plus layer, linetype and hatch standards.
5. **Catalogue library:** recliner, fabric, carpet and fixture catalogues with real dimensions, materials and textures (link to the `recliner-catalogue` repo).
6. **Renders:** a Blender script that takes the GLB and renders photoreal stills, plus a Twinmotion import preset.
7. **Visio:** native `.vsdx` export with D-Tools shape data.

---
© Awicon Technologies LLP. Third-party libraries in `vendor/` keep their own licences (three.js MIT, jsPDF MIT, svg2pdf.js MIT, jspdf-autotable MIT, JSZip MIT/GPLv3 dual).

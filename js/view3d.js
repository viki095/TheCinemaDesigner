// 3D / VR viewer — three.js. Builds the room from the design, imports LiDAR scans
// (OBJ / GLB / GLTF / USDZ), exports GLB for Blender & Twinmotion, and enters VR
// (Meta Quest browser) seated at the main listening position.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { VRButton } from "three/addons/webxr/VRButton.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { USDZLoader } from "three/addons/loaders/USDZLoader.js";

const MM = 0.001;

export class Viewer {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.xr.enabled = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0c10);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 200);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.roomGroup = new THREE.Group(); this.world.add(this.roomGroup);
    this.scanGroup = new THREE.Group(); this.world.add(this.scanGroup);
    this.scene.add(new THREE.HemisphereLight(0xbfc8ff, 0x201010, 0.35));
    this.vrButton = VRButton.createButton(this.renderer);
    this.vrButton.style.position = "static";
    this.renderer.xr.addEventListener("sessionstart", () => this._enterSeat(true));
    this.renderer.xr.addEventListener("sessionend", () => this._enterSeat(false));
    new ResizeObserver(() => this.resize()).observe(container);
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      // hide the star field when looking in from above the ceiling
      if (this.stars) this.stars.visible = this.renderer.xr.isPresenting || this.camera.position.y < this.ceilingY + this.world.position.y;
      this.renderer.render(this.scene, this.camera);
    });
    this.firstBuild = true;
  }

  resize() {
    const w = this.container.clientWidth || 800, h = this.container.clientHeight || 500;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%"; this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  build(design, project) {
    this.design = design; this.project = project;
    const g = this.roomGroup; this.stars = null;
    g.traverse(o => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
    g.clear();
    const r = design.room, W = r.width * MM, L = r.length * MM, H = r.height * MM;
    const cat = project.catalogues;
    const fabric = new THREE.Color(cat.upholstery.color || "#3b3f46");
    const carpet = new THREE.Color(cat.carpet.color || "#5a1f24");
    const leather = new THREE.Color(cat.recliner.color || "#8a5a3c");
    // world: x right, y up, z toward rear. Plan (x, y) -> (x, z).
    const P = (x, y, z) => new THREE.Vector3(x * MM, z * MM, y * MM);
    const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.BackSide });
    const room = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), [
      mat(fabric), mat(fabric), mat(0x0d0f1a), mat(carpet), mat(fabric), mat(0x1b1d22),
    ]);
    room.position.set(W / 2, H / 2, L / 2); room.name = "Room"; g.add(room);
    // star ceiling
    if (cat.lights.starCeiling) {
      const n = Math.round(W * L * 35), pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * W; pos[i * 3 + 1] = H - 0.005; pos[i * 3 + 2] = Math.random() * L; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.018 }));
      stars.name = "Star ceiling"; g.add(stars); this.stars = stars; this.ceilingY = H;
    }
    // screen
    const s = design.screen;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(s.width * MM, s.height * MM),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fb3d9, emissiveIntensity: 0.55 }));
    scr.position.copy(P(r.width / 2, 160, (s.z0 + s.z1) / 2)); scr.name = "Screen"; g.add(scr); // AT screen: LCR sit behind
    const screenLight = new THREE.PointLight(0x9fb3d9, 1.4, 12, 1.5); screenLight.position.copy(P(r.width / 2, 900, (s.z0 + s.z1) / 2)); g.add(screenLight);
    // risers + seats
    const sd = r.seating.seatDepth, sw = r.seating.seatWidth, rows = r.seating.rows;
    const riserMat = new THREE.MeshStandardMaterial({ color: carpet.clone().multiplyScalar(0.85), roughness: 1 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: leather, roughness: 0.55 });
    rows.forEach((row, i) => {
      if (row.riser > 0) {
        const y0 = row.distance - sd * 0.75 - 250, y1 = i < rows.length - 1 ? rows[i + 1].distance - sd * 0.75 - 250 : r.length;
        const b = new THREE.Mesh(new THREE.BoxGeometry(W, row.riser * MM, (y1 - y0) * MM), riserMat);
        b.position.copy(P(r.width / 2, (y0 + y1) / 2, row.riser / 2)); b.name = `Riser ${i + 1}`; g.add(b);
      }
      const x0 = r.width / 2 - row.seats * sw / 2;
      for (let k = 0; k < row.seats; k++) {
        const seat = new THREE.Group(); seat.name = `Recliner R${i + 1}-${k + 1}`;
        const cx = x0 + k * sw + sw / 2, base = row.riser;
        const part = (w, h, d, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * MM, h * MM, d * MM), leatherMat); m.position.copy(P(x, y, z)); m.rotation.x = rx; seat.add(m); };
        part(sw - 220, 180, 650, cx, row.distance - 250, base + 420);
        part(sw - 220, 750, 160, cx, row.distance + 180, base + 820, -0.25);
        part(110, 420, 760, cx - sw / 2 + 75, row.distance - 200, base + 330);
        part(110, 420, 760, cx + sw / 2 - 75, row.distance - 200, base + 330);
        part(sw - 220, 300, 400, cx, row.distance - 680, base + 280);
        g.add(seat);
      }
    });
    // speakers
    const spkMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6 });
    for (const sp of design.speakers) {
      let m;
      if (sp.kind === "height") { m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 24), spkMat); m.position.copy(P(sp.x, sp.y, r.height - 15)); }
      else if (sp.kind === "sub") { m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.45), spkMat); m.position.copy(P(sp.x, sp.y, 275)); }
      else {
        const vertical = sp.wall === "left" || sp.wall === "right";
        m = new THREE.Mesh(new THREE.BoxGeometry(vertical ? 0.12 : 0.24, 0.36, vertical ? 0.24 : 0.12), spkMat);
        const off = { front: [0, 70], rear: [0, -70], left: [70, 0], right: [-70, 0] }[sp.wall] || [0, 0];
        m.position.copy(P(sp.x + off[0], sp.y + off[1], sp.z));
      }
      m.name = `${sp.id} ${sp.name}`; g.add(m);
    }
    // projector
    const pr = design.projector;
    const pj = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.55), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    pj.position.copy(P(pr.x, pr.y, r.height - 300)); pj.name = "Projector"; g.add(pj);
    // wall lights
    const nWL = +cat.lights.wallLights || 0, per = Math.ceil(nWL / 2);
    for (let i = 0; i < nWL; i++) {
      const side = i % 2 === 0 ? 0.06 : r.width * MM - 0.06, k = Math.floor(i / 2);
      const y = 1800 + (r.length - 2800) * (per === 1 ? 0.5 : k / (per - 1));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb347, emissiveIntensity: 2 }));
      lamp.position.set(side, 1.8, y * MM); lamp.name = "Wall light"; g.add(lamp);
      if (i < 6) { const pl = new THREE.PointLight(0xffb347, 0.6, 3, 2); pl.position.copy(lamp.position); g.add(pl); }
    }
    if (this.firstBuild) { this.overview(); this.firstBuild = false; }
  }

  overview() {
    const r = this.design.room;
    this.camera.position.set(r.width * MM * 1.15, r.height * MM * 2.2, r.length * MM * 1.25);
    this.controls.target.set(r.width * MM / 2, 0.6, r.length * MM / 2);
  }

  seatView() {
    const m = this.design.mlp;
    this.camera.position.set(m.x * MM, (m.z + 100) * MM, m.y * MM + 0.01);
    this.controls.target.set(m.x * MM, ((this.design.screen.z0 + this.design.screen.z1) / 2) * MM, 0);
  }

  _enterSeat(on) {
    if (!this.design) return;
    const m = this.design.mlp, row = this.design.room.seating.rows[this.design.room.seating.mlpRow] || { riser: 0 };
    if (on) this.world.position.set(-m.x * MM, -row.riser * MM, -m.y * MM - 0.25);
    else this.world.position.set(0, 0, 0);
  }

  async exportGLB() {
    const exp = new GLTFExporter();
    const res = await exp.parseAsync(this.roomGroup, { binary: true });
    return new Blob([res], { type: "model/gltf-binary" });
  }

  snapshot() { return this.renderer.domElement.toDataURL("image/png"); }

  async importScan(file) {
    const url = URL.createObjectURL(file), name = file.name.toLowerCase();
    let obj;
    try {
      if (name.endsWith(".obj")) obj = await new OBJLoader().loadAsync(url);
      else if (name.endsWith(".glb") || name.endsWith(".gltf")) obj = (await new GLTFLoader().loadAsync(url)).scene;
      else if (name.endsWith(".usdz")) obj = await new USDZLoader().loadAsync(url);
      else throw new Error("Use OBJ, GLB, GLTF or USDZ");
    } finally { URL.revokeObjectURL(url); }
    this.scanGroup.clear();
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
    // Scans are usually metres; if the box is huge assume millimetres / centimetres.
    const unit = size.length() > 500 ? 0.001 : size.length() > 50 ? 0.01 : 1;
    obj.scale.setScalar(unit);
    obj.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x5dcaa5, wireframe: true, transparent: true, opacity: 0.35 }); });
    const b2 = new THREE.Box3().setFromObject(obj), s2 = b2.getSize(new THREE.Vector3());
    const swap = s2.x > s2.z; // put the long side along the room length (z)
    if (swap) obj.rotation.y = Math.PI / 2;
    const b3 = new THREE.Box3().setFromObject(obj), s3 = b3.getSize(new THREE.Vector3());
    obj.position.sub(new THREE.Vector3(b3.min.x, b3.min.y, b3.min.z));
    this.scanGroup.add(obj);
    return { width: Math.round(s3.x * 1000 / 10) * 10, length: Math.round(s3.z * 1000 / 10) * 10, height: Math.round(s3.y * 1000 / 10) * 10 };
  }

  toggleScan(v) { this.scanGroup.visible = v; }
}

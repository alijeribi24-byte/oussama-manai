import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const canvas = document.getElementById('lab3d');
const stage = document.getElementById('stage');
const tagsEl = document.getElementById('labTags');
const info = document.getElementById('labInfo');
const flowBtn = document.getElementById('labFlow');
const resetBtn = document.getElementById('labReset');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
catch (e) { document.getElementById('labFallback').hidden = false; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.48; controls.minDistance = 5; controls.maxDistance = 60;
controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.5;
canvas.addEventListener('pointerdown', () => controls.autoRotate = false);

/* ---------- materials ---------- */
const M = {
  steel: new THREE.MeshStandardMaterial({ color: 0x8d9aa3, metalness: .7, roughness: .35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x3b4a52, metalness: .6, roughness: .45 }),
  pipe: new THREE.MeshStandardMaterial({ color: 0x9aa8b0, metalness: .6, roughness: .3 }),
  pvc: new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: .1, roughness: .5 }),
  water: new THREE.MeshStandardMaterial({ color: 0x3b9fc4, transparent: true, opacity: .55, roughness: .1 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe9f2, transparent: true, opacity: .35, roughness: .05, metalness: 0 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: .9 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xf1ebe0, roughness: .85 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: .7 }),
  green: new THREE.MeshStandardMaterial({ color: 0x5f8f6a, roughness: .6, metalness: .2 }),
  brown: new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: .4 }),
  membrane: new THREE.MeshStandardMaterial({ color: 0xe9eef0, roughness: .5 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: .5, metalness: .3 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe2553a, roughness: .5, metalness: .2 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x1f5fd1, roughness: .5, metalness: .3 }),
  ground: new THREE.MeshStandardMaterial({ color: 0xe9e3d6, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ color: 0xa9c79a, roughness: 1 }),
};

/* ---------- helpers ---------- */
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; (parent || cur.group).add(m); return m;
}
function cyl(r, h, mat, x, y, z, seg = 32) { return mesh(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y + h / 2, z); }
function box(w, h, d, mat, x, y, z) { return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z); }
function pipe(points, r, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.05);
  mesh(new THREE.TubeGeometry(curve, 80, r, 16, false), mat);
  return curve;
}
function flange(x, y, z, r, axis = 'y') {
  const f = mesh(new THREE.CylinderGeometry(r, r, .08, 24), M.dark, x, y, z);
  if (axis === 'x') f.rotation.z = Math.PI / 2; if (axis === 'z') f.rotation.x = Math.PI / 2;
}
function flow(curve, color, n, speed, size = .09) {
  const geo = new THREE.SphereGeometry(size, 10, 10);
  const mat = new THREE.MeshBasicMaterial({ color });
  const dots = [];
  for (let i = 0; i < n; i++) { const d = new THREE.Mesh(geo, mat); d.userData.t = i / n; cur.group.add(d); dots.push(d); }
  cur.flows.push({ curve, dots, speed });
}
function label(name, pos, key) { cur.labels.push({ name, pos: new THREE.Vector3(...pos), key }); }

/* ---------- scenes ---------- */
const scenes = {};
let cur;

function baseScene(groundSize) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd8dc, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(12, 20, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera; c.left = -groundSize; c.right = groundSize; c.top = groundSize; c.bottom = -groundSize;
  scene.add(sun);
  const g = new THREE.Mesh(new THREE.CircleGeometry(groundSize, 64), M.ground);
  g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  return scene;
}

/* Hydraulic ram pump */
function buildRam() {
  const scene = baseScene(14);
  cur = { scene, group: new THREE.Group(), flows: [], labels: [], anim: [] };
  scene.add(cur.group);
  // supply tank on a raised base
  box(3, 2.2, 2.4, M.concrete, -7, 0, 0);
  cyl(1.1, 1.8, M.pvc, -7, 2.2, 0);
  mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.4, 32), M.water, -7, 3.0, 0);
  label('Supply tank', [-7, 4.3, 0], 'supply');
  // drive pipe sloping down to the pump
  const drive = pipe([[-6.1, 2.6, 0], [-5, 2.1, 0], [-2.5, 1.0, 0], [-0.8, .45, 0]], .16, M.pipe);
  flange(-0.8, .45, 0, .26, 'x');
  label('Drive pipe', [-3.6, 1.9, 0], 'drive');
  // pump body (cast tee)
  box(1.4, .7, .8, M.dark, 0, .1, 0);
  box(1.6, .1, 1.2, M.concrete, 0, 0, 0);
  // waste valve: housing + moving disc
  cyl(.22, .45, M.steel, -.35, .8, 0);
  const disc = mesh(new THREE.CylinderGeometry(.3, .3, .06, 24), M.orange, -.35, 1.3, 0);
  cur.anim.push(t => { const k = (t * 1.4) % 1; disc.position.y = 1.28 + (k < .5 ? k * .3 : (1 - k) * .3); });
  label('Waste valve', [-.5, 1.6, 0], 'waste');
  // check valve
  mesh(new THREE.SphereGeometry(.28, 24, 16), M.blue, .45, 1.0, 0);
  label('Check valve', [.6, 1.1, .5], 'check');
  // air chamber
  cyl(.5, 2.4, M.glass, .45, 1.2, 0);
  mesh(new THREE.SphereGeometry(.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, .45, 3.6, 0);
  const wl = mesh(new THREE.CylinderGeometry(.46, .46, 1, 32), M.water, .45, 1.7, 0);
  cur.anim.push(t => { const h = 1 + .25 * Math.sin(t * 2.8); wl.scale.y = h; wl.position.y = 1.2 + h / 2; });
  label('Air chamber', [.45, 4.2, 0], 'air');
  // delivery pipe up to the storage tank
  const del = pipe([[.95, 1.5, 0], [3, 1.5, 0], [5.2, 1.5, 0], [5.4, 1.8, 0], [5.4, 6.4, 0], [5.8, 6.8, 0]], .09, M.pvc);
  label('Delivery pipe', [3.6, 2.1, 0], 'delivery');
  // elevated storage tank on a frame
  for (const dx of [-0.8, .8]) for (const dz of [-0.8, .8]) box(.12, 6, .12, M.dark, 6.8 + dx, 0, dz);
  box(2, .15, 2, M.dark, 6.8, 6, 0);
  cyl(.9, 1.4, M.pvc, 6.8, 6.15, 0);
  label('Storage tank', [6.8, 8.1, 0], 'storage');
  // waste water outlet pool
  mesh(new THREE.CylinderGeometry(1, 1, .05, 32), M.water, -.3, .02, 1.6);
  flow(drive, 0x1d7fa8, 22, .22);
  flow(del, 0x6cc3e0, 14, .14, .07);
  cur.camPos = new THREE.Vector3(3, 8, 19); cur.target = new THREE.Vector3(0, 2.8, 0);
  cur.title = 'Hydraulic ram pump';
  cur.sub = 'ME320 Fluid Mechanics, MedTech, fall 2026. A pump that lifts part of a flow higher than its source, with no motor and no electricity.';
  cur.parts = {
    supply: ['Supply tank', 'Water stands above the pump, giving the drive pipe its head. Everything the pump does is paid for by this height.'],
    drive: ['Drive pipe', 'A long, rigid pipe where the water accelerates. Its length and slope set how much momentum builds up before each valve slam.'],
    waste: ['Waste valve', 'Stays open while the flow speeds up, then slams shut. The sudden stop creates a pressure surge, the water hammer that drives the cycle.'],
    check: ['Check valve', 'Opens only during the pressure surge, letting a slug of water into the air chamber, then closes so it cannot flow back.'],
    air: ['Air chamber', 'Trapped air is compressed by each surge and acts as a spring, smoothing the pulses into a steady flow up the delivery pipe.'],
    delivery: ['Delivery pipe', 'Carries a fraction of the water to a height well above the supply. The rest leaves through the waste valve.'],
    storage: ['Storage tank', 'The elevated tank where the lifted water collects, ready for irrigation or household use by gravity.'],
  };
  cur.note = 'My work: assumptions, boundary and initial conditions, and the governing and constitutive equations of the water-hammer cycle. A prototype is the next step.';
  return cur;
}

/* Olive mill wastewater to energy */
function buildBio() {
  const scene = baseScene(20);
  cur = { scene, group: new THREE.Group(), flows: [], labels: [], anim: [] };
  scene.add(cur.group);
  // olive mill building
  box(4, 2.6, 3.4, M.wall, -12, 0, 0);
  const roof = mesh(new THREE.CylinderGeometry(.01, 2.6, 1.3, 4, 1), M.roof, -12, 3.25, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1.1, 1, .95);
  box(1, 1.6, .1, M.dark, -12, 0, 1.72);
  label('Three-phase olive mill', [-12, 4.6, 0], 'mill');
  // margine storage
  cyl(1.4, 1.6, M.concrete, -7.5, 0, 0);
  mesh(new THREE.CylinderGeometry(1.3, 1.3, .05, 32), M.brown, -7.5, 1.55, 0);
  label('Margine storage', [-7.5, 2.4, 0], 'storage');
  // feed pump
  box(.8, .6, .6, M.blue, -5, 0, 0);
  // digester: tank + dome + heating jacket
  cyl(2, 3.4, M.green, -1.5, 0, 0);
  mesh(new THREE.SphereGeometry(2, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.membrane, -1.5, 3.4, 0).scale.y = .5;
  for (const y of [.7, 1.5, 2.3]) mesh(new THREE.TorusGeometry(2.04, .05, 8, 64), M.orange, -1.5, y, 0).rotation.x = Math.PI / 2;
  label('Mesophilic digester', [-1.5, 4.9, 0], 'digester');
  // digestate tank
  cyl(1, 1.2, M.concrete, -1.5, 0, 3.6);
  label('Digestate', [-1.5, 1.9, 3.6], 'digestate');
  // gas holder
  mesh(new THREE.SphereGeometry(1.6, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.membrane, 3, 0, -2.6);
  label('Gas holder', [3, 2.4, -2.6], 'holder');
  // cleaning and upgrading columns
  cyl(.38, 2.8, M.steel, 3.2, 0, 1.6); cyl(.38, 2.8, M.steel, 4.2, 0, 1.6);
  mesh(new THREE.SphereGeometry(.38, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.steel, 3.2, 2.8, 1.6);
  mesh(new THREE.SphereGeometry(.38, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.steel, 4.2, 2.8, 1.6);
  label('Cleaning and upgrading', [3.7, 3.6, 1.6], 'clean');
  // CHP engine container + stack + radiator
  box(3.4, 2, 1.8, M.dark, 8, 0, 0);
  cyl(.18, 2.4, M.steel, 9.2, 2, .5);
  box(1.2, .5, 1.2, M.steel, 7.2, 2, 0);
  label('CHP engine', [8, 3.1, -0.6], 'chp');
  // transformer + pylon + line
  box(1, 1.2, 1, M.steel, 11, 0, 0);
  const py = new THREE.Group(); cur.group.add(py); py.position.set(13, 0, 0);
  for (const [x, z] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { const leg = mesh(new THREE.CylinderGeometry(.05, .07, 5.6, 6), M.dark, x * .6, 2.8, z * .6, py); leg.rotation.z = x * .06; leg.rotation.x = -z * .06; }
  mesh(new THREE.BoxGeometry(2.4, .08, .08), M.dark, 0, 5.2, 0, py);
  label('Grid connection', [12, 6.2, 0], 'grid');
  // residential houses
  const houses = [[16.5, -2.4], [16.5, .2], [16.5, 2.8], [19, -1.1], [19, 1.6]];
  for (const [x, z] of houses) {
    box(1.6, 1.3, 1.6, M.wall, x, 0, z);
    const r = mesh(new THREE.CylinderGeometry(.01, 1.3, .8, 4, 1), M.roof, x, 1.7, z); r.rotation.y = Math.PI / 4;
  }
  label('Residential area', [17.6, 3, 0], 'homes');
  // pipes and flows
  const liq1 = pipe([[-10, .3, 0], [-8.9, .3, 0]], .12, M.pipe);
  const liq2 = pipe([[-6.1, .3, 0], [-5.4, .3, 0], [-4.6, .3, 0], [-3.5, .3, 0]], .12, M.pipe);
  const dig = pipe([[-1.5, .3, 2], [-1.5, .3, 2.6]], .12, M.pipe);
  const gas1 = pipe([[-1.5, 4.4, 0], [-1.5, 4.9, -1], [1, 4.4, -2.6], [2, 1.6, -2.6]], .1, M.yellow);
  const gas2 = pipe([[3.6, .6, -1.4], [3.2, .6, 0], [3.2, .6, 1.2]], .1, M.yellow);
  const gas3 = pipe([[4.2, 2.6, 1.6], [5.4, 2.6, 1.2], [6.3, 1.2, .6]], .1, M.yellow);
  const heat = pipe([[6.3, .5, -.6], [3, .5, -.2], [.5, .5, -.2]], .08, M.orange);
  const elec = new THREE.CatmullRomCurve3([[9.7, 1.4, 0], [11, 1.4, 0], [12.4, 5.2, 0], [13.6, 5.2, 0], [15.7, 1.6, 0]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(elec, 60, .025, 6, false), M.dark);
  flow(liq1, 0x4a3626, 5, .25); flow(liq2, 0x4a3626, 10, .2); flow(dig, 0x6b5a3a, 3, .25);
  flow(gas1, 0xf2b705, 12, .16); flow(gas2, 0xf2b705, 6, .2); flow(gas3, 0xf2b705, 8, .2);
  flow(heat, 0xe2553a, 10, .16, .07); flow(elec, 0x1f5fd1, 14, .3, .08);
  // grass patches
  for (const [x, z, r] of [[-12, -5, 3], [17.6, 0, 4.5], [-7, 5, 2]]) { const g = new THREE.Mesh(new THREE.CircleGeometry(r, 32), M.grass); g.rotation.x = -Math.PI / 2; g.position.set(x, .01, z); g.receiveShadow = true; cur.group.add(g); }
  cur.camPos = new THREE.Vector3(4, 16, 31); cur.target = new THREE.Vector3(3, 1.5, 0);
  cur.title = 'Olive mill wastewater to energy';
  cur.sub = 'Biomass and Bioenergy case study, five-person team, fall 2026. Replacing a three-phase olive mill’s fossil fuel with its own margines.';
  cur.parts = {
    mill: ['Three-phase olive mill', 'Three-phase extraction separates oil, pomace and a large volume of margines, the olive mill wastewater used here as feedstock.'],
    storage: ['Margine storage', 'Buffers the seasonal production of the mill so the digester can be fed steadily through the year.'],
    digester: ['Mesophilic digester', 'Anaerobic digestion at mesophilic temperature turns the organic load of the margines into biogas, mostly methane and CO₂.'],
    digestate: ['Digestate', 'What remains after digestion, stored before use as a soil amendment.'],
    holder: ['Gas holder', 'A membrane dome that stores raw biogas and evens out production before treatment.'],
    clean: ['Cleaning and upgrading', 'Removes H₂S, moisture and part of the CO₂ so the gas can run an engine without corrosion.'],
    chp: ['CHP engine', 'A gas engine makes electricity and recovers heat. The heat loop keeps the digester at temperature.'],
    grid: ['Grid connection', 'The electricity is stepped up and injected into the grid.'],
    homes: ['Residential area', 'A nearby residential area consumes the electricity exported by the plant.'],
  };
  cur.note = 'Field visit to an olive mill in Toukabeur, Béja. Flows: brown is margines, yellow is biogas, orange is recovered heat, blue is electricity.';
  return cur;
}


/* Sun-tracking PV system */
function buildSun() {
  const scene = baseScene(10);
  cur = { scene, group: new THREE.Group(), flows: [], labels: [], anim: [] };
  scene.add(cur.group);
  // concrete footing and mast
  box(1.6, .3, 1.6, M.concrete, 0, 0, 0);
  cyl(.14, 2.6, M.steel, 0, .3, 0);
  // azimuth stage (rotates around vertical axis)
  const az = new THREE.Group(); az.position.set(0, 2.9, 0); cur.group.add(az);
  mesh(new THREE.CylinderGeometry(.32, .32, .3, 32), M.blue, 0, 0, 0, az);
  mesh(new THREE.BoxGeometry(.25, .7, .9), M.dark, 0, .45, 0, az);
  // elevation axis
  const el = new THREE.Group(); el.position.set(0, .75, 0); az.add(el);
  const axle = mesh(new THREE.CylinderGeometry(.06, .06, 1.6, 16), M.steel, 0, 0, 0, el); axle.rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(.2, .2, .22, 24), M.blue, 0, 0, -.9, el).rotation.x = Math.PI / 2;
  // panel: frame + 6x4 cells
  const pan = new THREE.Group(); pan.position.set(0, .12, 0); el.add(pan);
  mesh(new THREE.BoxGeometry(3.2, .08, 2.2), M.steel, 0, 0, 0, pan);
  const cellM = new THREE.MeshStandardMaterial({ color: 0x1c2f5a, metalness: .5, roughness: .25 });
  for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) mesh(new THREE.BoxGeometry(.48, .02, .48), cellM, -1.3 + i * .52, .05, -.78 + k * .52, pan);
  // light sensor cluster with cross shade
  const sens = new THREE.Group(); sens.position.set(0, .06, 1.25); pan.add(sens);
  mesh(new THREE.BoxGeometry(.4, .04, .4), M.dark, 0, 0, 0, sens);
  mesh(new THREE.BoxGeometry(.4, .22, .03), M.pvc, 0, .12, 0, sens);
  mesh(new THREE.BoxGeometry(.03, .22, .4), M.pvc, 0, .12, 0, sens);
  for (const [x, z] of [[-.1, -.1], [.1, -.1], [-.1, .1], [.1, .1]]) mesh(new THREE.SphereGeometry(.035, 12, 8), M.orange, x, .04, z, sens);
  // controller box and battery on the mast
  box(.7, .5, .3, M.pvc, .32, 1.2, 0).position.z = .22;
  box(.6, .45, .5, M.dark, -.9, 0, .9);
  label('Solar panel', [-.9, 5.1, 0], 'panel');
  label('Light sensors', [1.4, 4.5, 1.6], 'sensors');
  label('Elevation motor', [-.4, 3.7, -1.4], 'elev');
  label('Azimuth motor', [.9, 2.9, .3], 'azim');
  label('Controller', [.4, 1.7, .5], 'ctrl');
  label('Battery', [-.9, .9, .9], 'batt');
  // sun on an arc across the sky
  const sunM = new THREE.Mesh(new THREE.SphereGeometry(.55, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.9, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffe9a3, transparent: true, opacity: .35 }));
  sunM.add(glow); cur.group.add(sunM);
  const arc = new THREE.EllipseCurve(0, 0, 6.5, 5.2, Math.PI * .05, Math.PI * .95, false, 0);
  const arcPts = arc.getPoints(60).map(p => new THREE.Vector3(p.x, p.y + .5, -3));
  const arcLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcPts), new THREE.LineDashedMaterial({ color: 0xe2a400, dashSize: .25, gapSize: .2 }));
  arcLine.computeLineDistances(); cur.group.add(arcLine);
  const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xf2b705 }));
  cur.group.add(ray);
  const target = new THREE.Vector3(), hub = new THREE.Vector3(), tmp = new THREE.Vector3();
  let az0 = 0, el0 = 0;
  cur.anim.push(t => {
    const u = (Math.sin(t * .35) + 1) / 2;
    const p = arc.getPoint(.02 + u * .96);
    sunM.position.set(-p.x, p.y + .5, -3 + Math.sin(u * Math.PI) * -1);
    el.getWorldPosition(hub);
    tmp.copy(sunM.position).sub(hub);
    const wantAz = Math.atan2(tmp.x, tmp.z);
    const wantEl = Math.atan2(Math.hypot(tmp.x, tmp.z), tmp.y);
    az0 += (wantAz - az0) * .06; el0 += (wantEl - el0) * .06;
    az.rotation.y = az0; el.rotation.x = el0;
    ray.geometry.setFromPoints([sunM.position.clone(), hub.clone()]);
  });
  cur.camPos = new THREE.Vector3(9, 7, 13); cur.target = new THREE.Vector3(0, 3.2, -1.5);
  cur.title = 'Sun-tracking photovoltaic system';
  cur.sub = 'Sophomore ISS project, Best Student Project Award 2025. A panel that follows the sun from sunrise to sunset, shown here as a dual-axis tracker.';
  cur.parts = {
    panel: ['Solar panel', 'Facing the sun directly keeps the light at normal incidence, so the panel collects noticeably more energy over a day than a fixed one.'],
    sensors: ['Light sensors', 'In this model, four light sensors sit split by a cross-shaped shade. When the sun moves, one side gets more light than the other, and that difference is the tracking signal.'],
    elev: ['Elevation motor', 'Tilts the panel up and down to follow the height of the sun.'],
    azim: ['Azimuth motor', 'Turns the whole head around the mast to follow the sun from east to west.'],
    ctrl: ['Controller', 'Reads the sensors, compares opposite pairs and drives the motors until the readings balance.'],
    batt: ['Battery', 'Stores the energy produced by the panel and powers the tracker itself.'],
  };
  cur.note = 'Watch the sun cross the sky: the panel turns and tilts to stay square to it. Illustrative model of how the tracker works.';
  return cur;
}

/* ---------- labels and info ---------- */
let active = null, sel = null;
function renderInfo() {
  const c = active;
  const p = sel && c.parts[sel];
  info.innerHTML = `<h3>${c.title}</h3><p class="sub">${c.sub}</p>` +
    (p ? `<div class="part"><b>${p[0]}</b><p>${p[1]}</p></div>` : `<p class="hint">Tap a label on the model to see what each part does.</p>`) +
    `<p class="hint">${c.note}</p>`;
}
function mountTags() {
  tagsEl.innerHTML = '';
  for (const l of active.labels) {
    const b = document.createElement('button');
    b.className = 'tag'; b.type = 'button'; b.textContent = l.name;
    b.addEventListener('click', () => { sel = l.key; tagsEl.querySelectorAll('.tag').forEach(x => x.classList.toggle('on', x === b)); renderInfo(); });
    tagsEl.appendChild(b); l.el = b;
  }
}
function placeTags() {
  const w = stage.clientWidth, h = stage.clientHeight, v = new THREE.Vector3();
  for (const l of active.labels) {
    v.copy(l.pos).project(camera);
    const vis = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1;
    l.el.classList.toggle('off', !vis);
    l.el.style.transform = `translate(${(v.x * .5 + .5) * w}px,${(-v.y * .5 + .5) * h}px)`;
  }
}

function show(key) {
  active = scenes[key] || (scenes[key] = key === 'ram' ? buildRam() : key === 'bio' ? buildBio() : buildSun());
  sel = null;
  camera.position.copy(active.camPos); controls.target.copy(active.target); controls.update();
  mountTags(); renderInfo(); resize();
}

/* ---------- loop ---------- */
let playing = !reduce, visible = false, t0 = performance.now(), last = t0, simT = 0;
flowBtn.textContent = playing ? 'Pause flow' : 'Play flow';
flowBtn.setAttribute('aria-pressed', String(!playing));
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < 560 ? 50 : 38; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
function frame(now) {
  if (!visible) { requestAnimationFrame(frame); return; }
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing) {
    simT += dt;
    for (const f of active.flows) for (const d of f.dots) { d.userData.t = (d.userData.t + dt * f.speed) % 1; d.position.copy(f.curve.getPointAt(d.userData.t)); }
    for (const a of active.anim) a(simT);
  } else if (simT === 0) {
    for (const f of active.flows) for (const d of f.dots) d.position.copy(f.curve.getPointAt(d.userData.t));
    for (const a of active.anim) a(0); simT = 1e-6;
  }
  controls.update();
  renderer.render(active.scene, camera);
  placeTags();
  requestAnimationFrame(frame);
}
new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: '100px' }).observe(stage);

/* ---------- controls ---------- */
flowBtn.addEventListener('click', () => { playing = !playing; flowBtn.textContent = playing ? 'Pause flow' : 'Play flow'; flowBtn.setAttribute('aria-pressed', String(!playing)); });
resetBtn.addEventListener('click', () => { camera.position.copy(active.camPos); controls.target.copy(active.target); controls.update(); });
const tabs = document.getElementById('labTabs');
tabs.addEventListener('click', e => {
  const b = e.target.closest('[data-scene]'); if (!b) return;
  tabs.querySelectorAll('[data-scene]').forEach(x => { const on = x === b; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); });
  simT = 0; show(b.dataset.scene);
});

function pick(key){tabs.querySelectorAll('[data-scene]').forEach(x => { const on = x.dataset.scene === key; x.setAttribute('aria-pressed', on); x.setAttribute('aria-selected', on); }); simT = 0; show(key);}
document.querySelectorAll('[data-open-scene]').forEach(a => a.addEventListener('click', () => pick(a.dataset.openScene)));
window.openScene = pick;
show('ram');
requestAnimationFrame(frame);

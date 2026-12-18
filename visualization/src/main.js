import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import "./style.css";

const API_BASE_URL = import.meta.env.PROD
  ? "https://everest-physika-api.onrender.com"
  : (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

// ============================================================
// EVEREST 3D DIGITAL TWIN
// Three.js visualization + live states from Physika runtime
// Conceptual educational geometry, not an engineering drawing.
// ============================================================

const container = document.getElementById("scene-container");

if (!container) {
  document.body.insertAdjacentHTML(
    "beforeend",
    "<h2>ERROR: #scene-container was not found in index.html</h2>"
  );
  throw new Error("Missing #scene-container");
}

container.style.width = "100%";
container.style.height = "min(68vh, 690px)";
container.style.minHeight = "500px";
container.style.position = "relative";
container.innerHTML = "";

function showRenderError(error) {
  console.error("[EVEREST 3D]", error);
  container.innerHTML = `
    <div style="padding:30px;color:#ff9999;font:14px Segoe UI,Arial">
      <h2>3D renderer could not start</h2>
      <p>${String(error.message || error)}</p>
      <p>Check browser WebGL support and GPU acceleration.</p>
    </div>`;
}

let renderer;

try {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance"
  });
} catch (error) {
  showRenderError(error);
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.setClearColor(0x07111e, 1);

renderer.domElement.style.width = "100%";
renderer.domElement.style.height = "100%";
renderer.domElement.style.display = "block";
renderer.domElement.style.touchAction = "none";
container.appendChild(renderer.domElement);

// ------------------------------------------------------------
// Scene and camera
// ------------------------------------------------------------

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07111e);
scene.fog = new THREE.Fog(0x07111e, 16, 32);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const initialCameraPosition = new THREE.Vector3(7.0, 4.8, 8.8);
camera.position.copy(initialCameraPosition);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.25, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.minDistance = 4;
controls.maxDistance = 22;

scene.add(new THREE.HemisphereLight(0xb7d6ff, 0x17243a, 2.1));

const keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
keyLight.position.set(6, 9, 7);
scene.add(keyLight);

const blueLight = new THREE.PointLight(0x258bff, 30, 18);
blueLight.position.set(-4, 2, 4);
scene.add(blueLight);

const warmLight = new THREE.PointLight(0xff9b50, 25, 18);
warmLight.position.set(4, 1, -4);
scene.add(warmLight);

const grid = new THREE.GridHelper(16, 32, 0x2b4563, 0x192c42);
grid.position.y = -2.9;
scene.add(grid);

const engine = new THREE.Group();
engine.name = "EVEREST_ENGINE";
scene.add(engine);

// ------------------------------------------------------------
// Materials
// ------------------------------------------------------------

const metal = new THREE.MeshStandardMaterial({
  color: 0x8293a7,
  metalness: 0.83,
  roughness: 0.27
});

const darkMetal = new THREE.MeshStandardMaterial({
  color: 0x34485e,
  metalness: 0.78,
  roughness: 0.32
});

const chamberMaterial = new THREE.MeshStandardMaterial({
  color: 0x80a6c2,
  metalness: 0.65,
  roughness: 0.28,
  transparent: true,
  opacity: 0.48,
  side: THREE.DoubleSide
});

const blueMaterial = new THREE.MeshStandardMaterial({
  color: 0x2495ef,
  emissive: 0x073d77,
  metalness: 0.58,
  roughness: 0.29
});

const orangeMaterial = new THREE.MeshStandardMaterial({
  color: 0xe99a49,
  emissive: 0x69300a,
  metalness: 0.58,
  roughness: 0.29
});

const componentGroups = new Map();
const movingMarkers = [];

// ------------------------------------------------------------
// Geometry helpers
// ------------------------------------------------------------

function makeComponent(key, label) {
  const group = new THREE.Group();
  group.name = key;
  group.userData.componentKey = key;
  group.userData.componentLabel = label;

  engine.add(group);
  componentGroups.set(key, group);

  return group;
}

function addMesh(parent, geometry, material, name) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function addRing(parent, radius, y, color = 0xa0b5c9, thickness = 0.045) {
  const ring = addMesh(
    parent,
    new THREE.TorusGeometry(radius, thickness, 12, 64),
    new THREE.MeshStandardMaterial({
      color,
      metalness: 0.85,
      roughness: 0.23
    }),
    "Structural_Ring"
  );

  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  return ring;
}

function addLabel(text, x, y, z, color = "#e5f2ff") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;

  const context = canvas.getContext("2d");
  context.fillStyle = "rgba(5,15,28,0.94)";
  context.fillRect(0, 8, 512, 112);
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.strokeRect(3, 11, 506, 106);

  context.font = "600 32px Segoe UI, Arial";
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, 256, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    })
  );

  sprite.position.set(x, y, z);
  sprite.scale.set(1.65, 0.42, 1);
  sprite.renderOrder = 10;
  engine.add(sprite);

  return sprite;
}

// ------------------------------------------------------------
// Main chamber and nozzle
// ------------------------------------------------------------

const chamberGroup = makeComponent("main_chamber", "Main chamber");

const chamber = addMesh(
  chamberGroup,
  new THREE.CylinderGeometry(0.61, 0.61, 1.2, 56, 1, true),
  chamberMaterial,
  "Chamber_Shell"
);
chamber.position.y = 0.42;

addRing(chamberGroup, 0.62, -0.18);
addRing(chamberGroup, 0.62, 1.02);
addRing(chamberGroup, 0.45, 1.23, 0xaac0d3, 0.065);

// Chamber upper head representation
const chamberHead = addMesh(
  chamberGroup,
  new THREE.SphereGeometry(0.59, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
  darkMetal,
  "Chamber_Head"
);
chamberHead.position.y = 1.02;

// Independent conceptual nozzle assembly, driven by Physika state.
const nozzleGroup = makeComponent("nozzle", "Nozzle");

const nozzleProfile = [
  new THREE.Vector2(1.02, -2.65),
  new THREE.Vector2(0.92, -2.18),
  new THREE.Vector2(0.75, -1.55),
  new THREE.Vector2(0.51, -0.88),
  new THREE.Vector2(0.37, -0.48),
  new THREE.Vector2(0.43, -0.25),
  new THREE.Vector2(0.53, -0.18)
];

const nozzle = addMesh(
  nozzleGroup,
  new THREE.LatheGeometry(nozzleProfile, 64),
  new THREE.MeshStandardMaterial({
    color: 0x92989d,
    metalness: 0.82,
    roughness: 0.43,
    side: THREE.DoubleSide
  }),
  "Nozzle_Bell"
);

addRing(nozzleGroup, 1.02, -2.62, 0xa1b5c8, 0.055);
addRing(nozzleGroup, 0.39, -0.47, 0xa1b5c8, 0.04);

// Decorative external nozzle bands
for (const y of [-2.2, -1.7, -1.2, -0.8]) {
  const r = y < -1.8 ? 0.96 : y < -1.3 ? 0.82 : y < -1 ? 0.65 : 0.52;
  addRing(nozzleGroup, r, y, 0x617b94, 0.025);
}

// ------------------------------------------------------------
// ------------------------------------------------------------
// ------------------------------------------------------------
// Live normalized thermal-state indicators
// Chamber halo faces the front camera. Nozzle halo follows exit rim.
// Dimensionless Physika state visualization, not a temperature map.
// ------------------------------------------------------------

function createThermalIndicator(
  group,
  name,
  radius,
  y,
  orientation = "horizontal",
  zOffset = 0
) {
  const indicatorGroup = new THREE.Group();
  indicatorGroup.name = name;
  indicatorGroup.position.set(0, y, zOffset);
  indicatorGroup.userData.thermalIndicator = true;

  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.045, 12, 96),
    new THREE.MeshBasicMaterial({
      color: 0x42c8ec,
      transparent: true,
      opacity: 0.10,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    })
  );
  glow.name = `${name}_Soft_Glow`;
  glow.rotation.x = orientation === "horizontal" ? Math.PI / 2 : 0;
  glow.renderOrder = 4;
  glow.userData.thermalIndicator = true;

  const core = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.012, 10, 96),
    new THREE.MeshStandardMaterial({
      color: 0x42c8ec,
      emissive: 0x42c8ec,
      emissiveIntensity: 0.65,
      metalness: 0.12,
      roughness: 0.3,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      toneMapped: false
    })
  );
  core.name = `${name}_Core_Ring`;
  core.rotation.x = orientation === "horizontal" ? Math.PI / 2 : 0;
  core.renderOrder = 5;
  core.userData.thermalIndicator = true;

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 20, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfff2dc,
      emissive: 0x42c8ec,
      emissiveIntensity: 1.4,
      roughness: 0.22,
      toneMapped: false
    })
  );
  marker.name = `${name}_State_Marker`;
  marker.renderOrder = 6;
  marker.userData.thermalIndicator = true;

  indicatorGroup.add(glow, core, marker);
  group.add(indicatorGroup);

  return { group: indicatorGroup, glow, core, marker, radius, orientation };
}

const thermalIndicatorMeshes = {
  // Front-facing ring, just outside the chamber's cylindrical shell.
  chamber: createThermalIndicator(
    chamberGroup,
    "Chamber_Normalized_Thermal_Halo",
    0.76,
    0.42,
    "front",
    0.66
  ),

  // Horizontal ring aligned with the nozzle exit rim.
  nozzle: createThermalIndicator(
    nozzleGroup,
    "Nozzle_Normalized_Thermal_Halo",
    1.10,
    -2.62,
    "horizontal",
    0
  )
};

// ------------------------------------------------------------
// Live thermal labels and normalized-state legend
// DOM labels are projected from 3D anchors every animation frame.
// ------------------------------------------------------------

const thermalOverlay = document.createElement("div");
thermalOverlay.id = "physika-thermal-overlay";
thermalOverlay.style.cssText = [
  "position:absolute",
  "inset:0",
  "z-index:8",
  "pointer-events:none",
  "overflow:hidden"
].join(";");

container.appendChild(thermalOverlay);

function createThermalOverlayLabel(title) {
  const element = document.createElement("div");

  element.style.cssText = [
    "position:absolute",
    "left:0",
    "top:0",
    "transform:translate(12px,-50%)",
    "padding:6px 9px",
    "border:1px solid #42c8ec",
    "border-radius:5px",
    "background:rgba(5,15,28,0.94)",
    "color:#42c8ec",
    "font:700 10px/1.2 Segoe UI,Arial,sans-serif",
    "letter-spacing:0.07em",
    "white-space:nowrap",
    "box-shadow:0 0 12px rgba(66,200,236,0.16)",
    "visibility:hidden",
    "opacity:0",
    "transition:color 180ms,border-color 180ms,box-shadow 180ms"
  ].join(";");

  element.textContent = `${title} ? --`;
  thermalOverlay.appendChild(element);

  return {
    title,
    element,
    anchor: new THREE.Vector3()
  };
}

const thermalOverlayLabels = {
  chamber: createThermalOverlayLabel("CHAMBER"),
  nozzle: createThermalOverlayLabel("NOZZLE")
};

// Anchors are local to the corresponding thermal indicator groups.
thermalOverlayLabels.chamber.anchor.set(0.94, 0.48, 0);
thermalOverlayLabels.nozzle.anchor.set(1.28, 0.14, 0);

// Compact legend in the viewport's upper-right corner.
const thermalLegend = document.createElement("div");
thermalLegend.id = "physika-thermal-legend";
thermalLegend.style.cssText = [
  "position:absolute",
  "right:14px",
  "top:14px",
  "width:154px",
  "padding:9px 11px",
  "border:1px solid rgba(93,125,158,0.65)",
  "border-radius:6px",
  "background:rgba(5,15,28,0.88)",
  "color:#d8e7f5",
  "font:600 9px/1.35 Segoe UI,Arial,sans-serif",
  "letter-spacing:0.10em",
  "box-shadow:0 5px 18px rgba(0,0,0,0.24)"
].join(";");

const legendTitle = document.createElement("div");
legendTitle.textContent = "NORMALIZED STATE";
legendTitle.style.marginBottom = "7px";

const legendGradient = document.createElement("div");
legendGradient.style.cssText =
  "height:6px;border-radius:6px;" +
  "background:linear-gradient(90deg,#42c8ec 0%,#7bcbbd 48%,#ffa34a 100%);";

const legendScale = document.createElement("div");
legendScale.style.cssText =
  "display:flex;justify-content:space-between;margin-top:5px;" +
  "color:#91a8bf;font-size:8px;letter-spacing:0.04em;";

const legendLow = document.createElement("span");
legendLow.textContent = "LOW ? 0";

const legendHigh = document.createElement("span");
legendHigh.textContent = "HIGH ? 1";

legendScale.append(legendLow, legendHigh);
thermalLegend.append(legendTitle, legendGradient, legendScale);
thermalOverlay.appendChild(thermalLegend);

function updateThermalOverlayPositions() {
  const width = container.clientWidth;
  const height = container.clientHeight;

  if (!width || !height) return;

  camera.updateMatrixWorld();

  const entries = [
    ["chamber", thermalIndicatorMeshes.chamber],
    ["nozzle", thermalIndicatorMeshes.nozzle]
  ];

  for (const [key, indicator] of entries) {
    const label = thermalOverlayLabels[key];

    if (!indicator.group.visible) {
      label.element.style.visibility = "hidden";
      continue;
    }

    indicator.group.updateWorldMatrix(true, false);

    const projected = indicator.group.localToWorld(
      label.anchor.clone()
    );

    projected.project(camera);

    if (
      projected.z < -1 ||
      projected.z > 1 ||
      projected.x < -1.1 ||
      projected.x > 1.1 ||
      projected.y < -1.1 ||
      projected.y > 1.1
    ) {
      label.element.style.visibility = "hidden";
      continue;
    }

    const screenX = (projected.x * 0.5 + 0.5) * width;
    const screenY = (-projected.y * 0.5 + 0.5) * height;

    // Keep labels within the viewport even when the camera is orbited.
    const left = Math.max(8, Math.min(width - 145, screenX));
    const top = Math.max(18, Math.min(height - 18, screenY));

    label.element.style.left = `${left}px`;
    label.element.style.top = `${top}px`;
    label.element.style.visibility = "visible";
  }
}

// LOX and methane turbomachinery assemblies
// ------------------------------------------------------------


function createTurbomachinery(side, material, key, label) {
  const group = makeComponent(key, label);

  // Compact upper powerhead arrangement.
  group.position.set(side * 1.05, 2.05, 0.08);
  group.rotation.z = side * -0.09;

  // Main structural casing.
  const casing = addMesh(
    group,
    new THREE.BoxGeometry(0.86, 0.60, 0.72),
    darkMetal,
    "Turbomachinery_Casing"
  );

  // Enclosed horizontal mechanical housing.
  const housing = addMesh(
    group,
    new THREE.CylinderGeometry(0.34, 0.34, 0.88, 48),
    material,
    "Enclosed_Rotor_Housing"
  );
  housing.rotation.z = Math.PI / 2;

  // Machined end plates and external flanges.
  for (const z of [-0.47, 0.47]) {
    const flange = addMesh(
      group,
      new THREE.CylinderGeometry(0.36, 0.36, 0.10, 48),
      metal,
      "Turbomachinery_Flange"
    );

    flange.rotation.x = Math.PI / 2;
    flange.position.z = z;

    const outerRing = addMesh(
      group,
      new THREE.TorusGeometry(0.305, 0.025, 12, 56),
      material,
      "Machined_Flange_Ring"
    );
    outerRing.position.z = z > 0 ? 0.53 : -0.53;

    // External flange fasteners.
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI * 2 / 10;

      const bolt = addMesh(
        group,
        new THREE.SphereGeometry(0.027, 12, 12),
        metal,
        "Flange_Fastener"
      );

      bolt.position.set(
        Math.cos(angle) * 0.315,
        Math.sin(angle) * 0.315,
        z > 0 ? 0.535 : -0.535
      );
    }
  }

  // Raised external casing / mechanical cover.
  const upperCover = addMesh(
    group,
    new THREE.SphereGeometry(0.34, 36, 24),
    material,
    "Upper_Machinery_Cover"
  );
  upperCover.scale.set(1.12, 0.70, 0.90);
  upperCover.position.set(0, 0.30, 0);

  // Upper pipe outlet and neck.
  const outlet = addMesh(
    group,
    new THREE.CylinderGeometry(0.105, 0.145, 0.30, 28),
    metal,
    "Upper_Pipe_Outlet"
  );
  outlet.position.set(side * 0.10, 0.56, 0.06);

  const outletFlange = addMesh(
    group,
    new THREE.CylinderGeometry(0.16, 0.16, 0.055, 32),
    material,
    "Outlet_Flange"
  );
  outletFlange.position.set(side * 0.10, 0.73, 0.06);

  // Side inlet / outlet stub.
  const sidePort = addMesh(
    group,
    new THREE.CylinderGeometry(0.105, 0.13, 0.30, 28),
    metal,
    "External_Side_Port"
  );
  sidePort.rotation.z = Math.PI / 2;
  sidePort.position.set(-side * 0.53, -0.12, 0.02);

  // Base mounting feet.
  for (const x of [-0.28, 0.28]) {
    const foot = addMesh(
      group,
      new THREE.BoxGeometry(0.18, 0.15, 0.36),
      metal,
      "Machinery_Mount"
    );
    foot.position.set(x, -0.36, 0);
  }

  return group;
}


createTurbomachinery(
  -1, blueMaterial, "lox_turbomachinery", "LOX turbomachinery"
);

createTurbomachinery(
  1, orangeMaterial, "methane_turbomachinery", "Methane turbomachinery"
);

// ------------------------------------------------------------
// Preburner assemblies
// ------------------------------------------------------------

function createPreburner(side, material, key, label) {
  const group = makeComponent(key, label);
  group.position.set(side * 0.82, 2.95, 0.12);

  const body = addMesh(
    group,
    new THREE.CylinderGeometry(0.32, 0.36, 0.78, 40),
    darkMetal,
    "Preburner_Housing"
  );

  const cap = addMesh(
    group,
    new THREE.CylinderGeometry(0.26, 0.26, 0.12, 40),
    material,
    "Preburner_Cap"
  );
  cap.position.y = 0.43;

  const neck = addMesh(
    group,
    new THREE.CylinderGeometry(0.17, 0.24, 0.3, 32),
    metal,
    "Preburner_Neck"
  );
  neck.position.y = -0.5;

  addRing(group, 0.35, -0.29, 0xa8bacb, 0.04);

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const bolt = addMesh(
      group,
      new THREE.SphereGeometry(0.035, 10, 10),
      metal,
      "Mounting_Bolt"
    );
    bolt.position.set(
      Math.cos(angle) * 0.34,
      -0.24,
      Math.sin(angle) * 0.34
    );
  }

  return group;
}

createPreburner(
  -1, blueMaterial, "lox_preburner", "LOX preburner"
);

createPreburner(
  1, orangeMaterial, "methane_preburner", "Methane preburner"
);

// ------------------------------------------------------------

// ------------------------------------------------------------
// Integrated upper powerhead support and external pipework
// Conceptual reconstruction; internal layout is not verified.
// ------------------------------------------------------------

const powerheadStructure = new THREE.Group();
powerheadStructure.name = "Conceptual_Upper_Powerhead_Structure";
engine.add(powerheadStructure);

const powerheadMetal = new THREE.MeshStandardMaterial({
  color: 0x88949d,
  metalness: 0.86,
  roughness: 0.34
});

const powerheadDark = new THREE.MeshStandardMaterial({
  color: 0x303b45,
  metalness: 0.82,
  roughness: 0.38
});

// Rear support rails.
for (const side of [-1, 1]) {
  const upright = new THREE.Mesh(
    new THREE.BoxGeometry(0.105, 1.05, 0.12),
    powerheadMetal
  );
  upright.position.set(side * 1.24, 2.78, -0.48);
  powerheadStructure.add(upright);

  const upperRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.09, 0.12),
    powerheadDark
  );
  upperRail.position.set(side * 0.88, 3.46, -0.40);
  powerheadStructure.add(upperRail);
}

// Cross-support behind the machinery.
const upperCrossSupport = new THREE.Mesh(
  new THREE.BoxGeometry(2.36, 0.12, 0.15),
  powerheadMetal
);
upperCrossSupport.position.set(0, 3.52, -0.42);
powerheadStructure.add(upperCrossSupport);

// Central external manifold housing.
const manifoldHousing = new THREE.Mesh(
  new THREE.BoxGeometry(0.55, 0.42, 0.54),
  powerheadDark
);
manifoldHousing.position.set(0, 2.78, -0.04);
powerheadStructure.add(manifoldHousing);

// External valve bodies on the manifold.
for (const side of [-1, 1]) {
  const valveBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.15, 0.24, 28),
    powerheadMetal
  );
  valveBody.position.set(side * 0.38, 2.77, 0.22);
  powerheadStructure.add(valveBody);

  const valveTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.20, 20),
    powerheadDark
  );
  valveTop.position.set(side * 0.38, 2.98, 0.22);
  powerheadStructure.add(valveTop);
}

// Reusable conceptual external metal pipe.
function addPowerheadTube(points, radius, name) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );

  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, radius, 12, false),
    powerheadMetal.clone()
  );

  tube.name = name;
  powerheadStructure.add(tube);

  // Small coupling rings at the ends.
  for (const t of [0.04, 0.96]) {
    const p = curve.getPoint(t);
    const coupling = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.65, 16, 16),
      powerheadDark
    );
    coupling.position.copy(p);
    powerheadStructure.add(coupling);
  }

  return tube;
}

// LOX-side external powerhead pipe representation.
addPowerheadTube(
  [
    [-1.12, 2.10, 0.48],
    [-1.18, 2.35, 0.54],
    [-0.92, 2.57, 0.57],
    [-0.55, 2.68, 0.48],
    [-0.38, 2.82, 0.42]
  ],
  0.048,
  "Conceptual_LOX_Powerhead_Pipe"
);

// Methane-side external powerhead pipe representation.
addPowerheadTube(
  [
    [1.12, 2.10, 0.48],
    [1.18, 2.35, 0.54],
    [0.92, 2.57, 0.57],
    [0.55, 2.68, 0.48],
    [0.38, 2.82, 0.42]
  ],
  0.048,
  "Conceptual_Methane_Powerhead_Pipe"
);

// Upper crossover plumbing representation.
addPowerheadTube(
  [
    [-0.70, 3.25, -0.02],
    [-0.70, 3.42, 0.10],
    [-0.30, 3.58, 0.12],
    [0.30, 3.58, 0.12],
    [0.70, 3.42, 0.10],
    [0.70, 3.25, -0.02]
  ],
  0.038,
  "Conceptual_Upper_Crossover_Pipe"
);

// Conceptual LOX and methane architecture paths
// ------------------------------------------------------------

function createConnection(key, name, coordinates, color, material) {
  const group = makeComponent(key, name);

  const curve = new THREE.CatmullRomCurve3(
    coordinates.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );

  const tube = addMesh(
    group,
    new THREE.TubeGeometry(curve, 100, 0.065, 14, false),
    material,
    `${key}_Tube`
  );

  tube.material = material.clone();
  tube.material.color.setHex(color);

  if (tube.material.emissive) {
    tube.material.emissive.setHex(color);
    tube.material.emissiveIntensity =
      0.95;
  }

  tube.material.metalness = 0.18;
  tube.material.roughness = 0.3;

  const jointMaterial = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.75,
    roughness: 0.28
  });

  // Conceptual metallic end couplings for external pipe connections.
  const couplingMaterial = new THREE.MeshStandardMaterial({
    color: 0xb0bbc4,
    metalness: 0.88,
    roughness: 0.25
  });

  for (const t of [0.025, 0.975]) {
    const coupling = addMesh(
      group,
      new THREE.TorusGeometry(0.082, 0.018, 14, 36),
      couplingMaterial,
      "External_Pipe_End_Coupling"
    );

    coupling.position.copy(curve.getPoint(t));

    const tangent = curve.getTangent(t).normalize();
    coupling.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      tangent
    );
  }

  for (const t of [0.08, 0.33, 0.66, 0.94]) {
    const joint = addMesh(
      group,
      new THREE.SphereGeometry(0.095, 16, 16),
      jointMaterial,
      "Path_Connection"
    );
    joint.position.copy(curve.getPoint(t));
  }

  for (let i = 0; i < 6; i++) {
    const marker = addMesh(
      group,
      new THREE.SphereGeometry(0.11, 20, 20),
      new THREE.MeshStandardMaterial({
        color: 0xf4fbff,
        emissive: color,
        emissiveIntensity: 4.0,
        roughness: 0.2,
        toneMapped: false
      }),
      "Visual_Path_Marker"
    );

    marker.visible = false;

    movingMarkers.push({
      mesh: marker,
      curve,
      offset: i / 6,
      pathKey: key
    });
  }

  return group;
}

createConnection(
  "lox_chamber_connection",
  "LOX architecture connection",
  [
    [-0.72, 0.34, 0.48],
    [-0.94, 0.48, 0.52],
    [-1.30, 0.60, 0.50],
    [-1.60, 0.84, 0.45],
    [-1.67, 1.30, 0.40],
    [-1.66, 1.82, 0.36],
    [-1.60, 2.28, 0.32],
    [-1.30, 2.57, 0.30],
    [-0.92, 2.57, 0.28]
  ],
  0x43aaff,
  blueMaterial
);

createConnection(
  "methane_chamber_connection",
  "Methane architecture connection",
  [
    [0.72, 0.34, 0.48],
    [0.94, 0.48, 0.52],
    [1.30, 0.60, 0.50],
    [1.60, 0.84, 0.45],
    [1.67, 1.30, 0.40],
    [1.66, 1.82, 0.36],
    [1.60, 2.28, 0.32],
    [1.30, 2.57, 0.30],
    [0.92, 2.57, 0.28]
  ],
  0xffa04d,
  orangeMaterial
);

// ------------------------------------------------------------
// Structural frame and visual labels
// ------------------------------------------------------------

const frame = new THREE.Group();
frame.name = "Structural_Frame";
engine.add(frame);

for (const side of [-1, 1]) {
  const column = addMesh(
    frame,
    new THREE.BoxGeometry(0.14, 2.15, 0.16),
    metal,
    "Support_Column"
  );

  column.position.set(side * 0.91, -0.05, -0.35);

  const crossbar = addMesh(
    frame,
    new THREE.BoxGeometry(0.2, 0.13, 0.9),
    darkMetal,
    "Support_Crossbar"
  );

  crossbar.position.set(side * 0.91, 0.95, -0.35);
}


// ------------------------------------------------------------
// Independent conceptual EVEREST test stand
// Exterior visualization only; not a structural engineering model.
// ------------------------------------------------------------

const testStand = new THREE.Group();
testStand.name = "EVEREST_TEST_STAND";
engine.add(testStand);

const standSteel = new THREE.MeshStandardMaterial({
  color: 0x59636b,
  metalness: 0.82,
  roughness: 0.38
});

const standDark = new THREE.MeshStandardMaterial({
  color: 0x252d34,
  metalness: 0.76,
  roughness: 0.43
});

const standRed = new THREE.MeshStandardMaterial({
  color: 0x852f35,
  metalness: 0.58,
  roughness: 0.39
});

const standHighlight = new THREE.MeshStandardMaterial({
  color: 0xaab3ba,
  metalness: 0.88,
  roughness: 0.27
});

// Helper: cylindrical structural member between two points.
function addStandStrut(start, end, radius, material, name) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = new THREE.Vector3().subVectors(b, a);
  const length = direction.length();

  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 16),
    material
  );

  mesh.name = name;
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.normalize()
  );

  testStand.add(mesh);
  return mesh;
}

// Helper: rectangular structural beam.
function addStandBeam(position, size, material, name) {
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(size[0], size[1], size[2]),
    material
  );

  beam.name = name;
  beam.position.set(position[0], position[1], position[2]);
  testStand.add(beam);
  return beam;
}

// Open perimeter platform. The centre remains clear for the nozzle.
const deckY = -2.28;

addStandBeam(
  [0, deckY, -1.48],
  [4.15, 0.17, 0.20],
  standDark,
  "Test_Stand_Rear_Perimeter_Rail"
);

addStandBeam(
  [0, deckY, 1.48],
  [4.15, 0.17, 0.20],
  standDark,
  "Test_Stand_Front_Perimeter_Rail"
);

for (const side of [-1, 1]) {
  addStandBeam(
    [side * 1.98, deckY, 0],
    [0.20, 0.17, 3.0],
    standSteel,
    "Test_Stand_Side_Rail"
  );

  // Side deck strips, outside nozzle clearance.
  addStandBeam(
    [side * 1.73, deckY - 0.10, 0],
    [0.42, 0.08, 2.78],
    standDark,
    "Test_Stand_Deck_Panel"
  );

  // Perimeter reinforcement below the platform.
  addStandBeam(
    [side * 1.86, deckY - 0.17, 0],
    [0.12, 0.13, 2.90],
    standHighlight,
    "Platform_Reinforcement"
  );
}

// Four angled main support legs.
for (const sideX of [-1, 1]) {
  for (const sideZ of [-1, 1]) {
    const top = [
      sideX * 1.16,
      0.78,
      sideZ * 0.95
    ];

    const lower = [
      sideX * 2.00,
      -2.82,
      sideZ * 1.52
    ];

    addStandStrut(
      top,
      lower,
      0.085,
      standSteel,
      "Main_Angled_TestStand_Leg"
    );

    // Red lower foot bracket.
    addStandBeam(
      [
        sideX * 1.99,
        -2.78,
        sideZ * 1.51
      ],
      [0.25, 0.34, 0.23],
      standRed,
      "Red_TestStand_Foot_Bracket"
    );

    // Ground contact foot.
    addStandBeam(
      [
        sideX * 2.01,
        -2.94,
        sideZ * 1.53
      ],
      [0.55, 0.12, 0.46],
      standDark,
      "TestStand_Ground_Foot"
    );

    // Foot top plate.
    addStandBeam(
      [
        sideX * 2.01,
        -2.87,
        sideZ * 1.53
      ],
      [0.32, 0.055, 0.29],
      standHighlight,
      "TestStand_Foot_Mount"
    );
  }
}

// Rear-side diagonal bracing.
// Front-facing X-braces are omitted to keep the engine unobstructed.
for (const sideZ of [-1]) {
  addStandStrut(
    [-1.98, -2.24, sideZ * 1.42],
    [1.17, 0.60, sideZ * 0.94],
    0.034,
    standHighlight,
    "TestStand_Diagonal_Brace"
  );

  addStandStrut(
    [1.98, -2.24, sideZ * 1.42],
    [-1.17, 0.60, sideZ * 0.94],
    0.034,
    standHighlight,
    "TestStand_Cross_Brace"
  );
}

// Short upper mounting brackets, behind the engine assembly.
for (const side of [-1, 1]) {
  addStandStrut(
    [side * 1.20, 1.0, -1.0],
    [side * 1.52, 1.35, -0.78],
    0.065,
    standRed,
    "Upper_TestStand_Mount"
  );
}

// Small visible platform fasteners.
for (const sideX of [-1, 1]) {
  for (const sideZ of [-1, 1]) {
    const fastener = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.025, 20),
      standHighlight
    );

    fastener.name = "Platform_Fastener";
    fastener.position.set(
      sideX * 1.82,
      deckY - 0.015,
      sideZ * 1.30
    );
    fastener.rotation.x = Math.PI / 2;
    testStand.add(fastener);
  }
}


addLabel("POWERHEAD", 0, 3.72, 0.70);
addLabel("MAIN CHAMBER", 0, 0.45, 0.85);
addLabel("NOZZLE", 0, -1.65, 1.12);
addLabel("LOX PREBURNER", -2.05, 3.20, 0.18, "#89ceff");
addLabel("METHANE PREBURNER", 2.05, 3.20, 0.18, "#ffc384");
addLabel("LOX TURBOMACHINERY", -2.45, 1.90, 0.30, "#89ceff");
addLabel("METHANE TURBOMACHINERY", 2.45, 1.90, 0.30, "#ffc384");

engine.rotation.y = -0.10;

// ------------------------------------------------------------
// Component selection
// ------------------------------------------------------------

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

let selectedHelper = null;

const inspection = document.createElement("div");
inspection.id = "component-inspection";
inspection.style.cssText = `
  padding:10px 16px;
  color:#b9cce0;
  background:#0d1b2c;
  border-top:1px solid #20364f;
  font:11px Segoe UI,Arial;
`;
inspection.textContent =
  "Select an engine assembly to inspect its component identity and Physika state.";

container.parentElement.appendChild(inspection);

function findComponentRoot(object) {
  let current = object;

  while (current && current !== engine) {
    if (current.userData.componentKey) return current;
    current = current.parent;
  }

  return null;
}

renderer.domElement.addEventListener("pointerup", (event) => {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  const hits = raycaster.intersectObject(engine, true);
  if (!hits.length) return;

  const root = findComponentRoot(hits[0].object);
  if (!root) return;

  if (selectedHelper) scene.remove(selectedHelper);

  selectedHelper = new THREE.BoxHelper(root, 0x38536c);
  selectedHelper.material.transparent = true;
  selectedHelper.material.opacity = 0.32;
  selectedHelper.material.depthWrite = false;
  scene.add(selectedHelper);

  inspection.textContent =
    `SELECTED: ${root.userData.componentLabel} | ` +
    `Physika component key: ${root.userData.componentKey}`;
});

// ------------------------------------------------------------
// Visual controls
// ------------------------------------------------------------

let markersActive = true;

const flowButton = document.getElementById("flow-button");
const resetButton = document.getElementById("reset-button");

if (flowButton) {
  flowButton.textContent = "Pause visual markers";

  flowButton.addEventListener("click", () => {
    markersActive = !markersActive;
    flowButton.textContent = markersActive
      ? "Pause visual markers"
      : "Resume visual markers";
  });
}

if (resetButton) {
  resetButton.addEventListener("click", () => {
    camera.position.copy(initialCameraPosition);
    controls.target.set(0, 0.25, 0);
    controls.update();

    if (selectedHelper) {
      scene.remove(selectedHelper);
      selectedHelper = null;
    }
  });
}

// ------------------------------------------------------------
// ------------------------------------------------------------
// Optional synthetic path audio.
// Audio intensity is driven by connectivity returned by Physika.
// This is an educational sound visualization, not engine audio.
// ------------------------------------------------------------

let pathAudioEnabled = false;
let pathAudioContext = null;
let pathAudioMaster = null;
let pathAudioChannels = null;

let pathAudioLevels = {
  lox: 0,
  methane: 0
};

const audioButton = document.createElement("button");
audioButton.type = "button";
audioButton.className = "control-button";
audioButton.textContent = "Enable synthetic path audio";
audioButton.style.cssText = "width:100%;margin-top:8px;";

const audioNote = document.createElement("div");
audioNote.textContent = "Optional synthetic LOX and methane path sounds.";
audioNote.style.cssText =
  "font-size:9px;color:#8199b2;margin-top:6px;line-height:1.5;";

if (flowButton?.parentElement) {
  flowButton.insertAdjacentElement("afterend", audioButton);
  audioButton.insertAdjacentElement("afterend", audioNote);
}

function createPathAudioChannel(filterFrequency, toneFrequency) {
  const buffer = pathAudioContext.createBuffer(
    1,
    pathAudioContext.sampleRate,
    pathAudioContext.sampleRate
  );

  const noiseData = buffer.getChannelData(0);

  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = (Math.random() * 2 - 1) * 0.35;
  }

  const noise = pathAudioContext.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;

  const filter = pathAudioContext.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFrequency;
  filter.Q.value = 0.6;

  const noiseGain = pathAudioContext.createGain();
  noiseGain.gain.value = 0;

  const oscillator = pathAudioContext.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.value = toneFrequency;

  const toneGain = pathAudioContext.createGain();
  toneGain.gain.value = 0;

  const channel = pathAudioContext.createGain();
  channel.gain.value = 1;

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(channel);

  oscillator.connect(toneGain);
  toneGain.connect(channel);

  channel.connect(pathAudioMaster);

  noise.start();
  oscillator.start();

  return { noiseGain, toneGain };
}

function initializePathAudio() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) {
    throw new Error("Web Audio API is not supported by this browser.");
  }

  pathAudioContext = new AudioContextClass();

  pathAudioMaster = pathAudioContext.createGain();
  pathAudioMaster.gain.value = 0.7;
  pathAudioMaster.connect(pathAudioContext.destination);

  pathAudioChannels = {
    lox: createPathAudioChannel(270, 58),
    methane: createPathAudioChannel(480, 86)
  };
}

function updateAudioChannel(channel, level) {
  if (!pathAudioContext || !channel) return;

  const effectiveLevel = pathAudioEnabled
    ? Math.max(0, Math.min(1, level))
    : 0;

  const now = pathAudioContext.currentTime;

  channel.noiseGain.gain.setTargetAtTime(
    effectiveLevel * 0.10,
    now,
    0.09
  );

  channel.toneGain.gain.setTargetAtTime(
    effectiveLevel * 0.012,
    now,
    0.09
  );
}

function updateAudioFromPhysika(lox, methane) {
  pathAudioLevels.lox = Number.isFinite(lox)
    ? Math.max(0, Math.min(1, lox))
    : 0;

  pathAudioLevels.methane = Number.isFinite(methane)
    ? Math.max(0, Math.min(1, methane))
    : 0;

  if (!pathAudioChannels) return;

  updateAudioChannel(
    pathAudioChannels.lox,
    pathAudioLevels.lox
  );

  updateAudioChannel(
    pathAudioChannels.methane,
    pathAudioLevels.methane
  );
}

audioButton.addEventListener("click", async () => {
  try {
    if (!pathAudioContext) {
      initializePathAudio();
    }

    await pathAudioContext.resume();

    pathAudioEnabled = !pathAudioEnabled;

    audioButton.textContent = pathAudioEnabled
      ? "Mute synthetic path audio"
      : "Enable synthetic path audio";

    audioNote.textContent = pathAudioEnabled
      ? "Audio follows the latest Physika connectivity outputs."
      : "Audio muted.";

    updateAudioFromPhysika(
      pathAudioLevels.lox,
      pathAudioLevels.methane
    );

  } catch (error) {
    audioNote.textContent = error.message;
    console.error("[EVEREST audio]", error);
  }
});
// Physika live state integration
// ------------------------------------------------------------

const componentDefinitions = [
  ["lox_preburner", "LOX preburner"],
  ["lox_turbomachinery", "LOX turbomachinery"],
  ["lox_chamber_connection", "LOX chamber connection"],
  ["methane_preburner", "Methane preburner"],
  ["methane_turbomachinery", "Methane turbomachinery"],
  ["methane_chamber_connection", "Methane chamber connection"],
  ["main_chamber", "Main chamber"],
  ["nozzle", "Nozzle"],
  ["architecture_complete", "Overall architecture"]
];

const statusCard = document.querySelector(".status-card");
const connectionStatus = statusCard?.querySelector(".connection-status");
const statusDescription = statusCard?.querySelector("p");

let componentList = null;
let updateLabel = null;

if (statusCard) {
  componentList = document.createElement("div");
  componentList.id = "physika-component-list";
  componentList.style.cssText =
    "margin-top:12px;border-top:1px solid #20364f;";

  for (const [key, label] of componentDefinitions) {
    const row = document.createElement("div");
    row.dataset.component = key;
    row.style.cssText =
      "display:flex;justify-content:space-between;gap:8px;padding:8px 0;" +
      "border-bottom:1px solid #20364f;color:#9eb1c7;font-size:11px;";

    const name = document.createElement("span");
    name.textContent = label;

    const value = document.createElement("strong");
    value.textContent = "WAITING";
    value.style.color = "#d8a45e";

    row.append(name, value);
    componentList.appendChild(row);
  }

  if (statusDescription) {
    statusCard.insertBefore(componentList, statusDescription);
  } else {
    statusCard.appendChild(componentList);
  }

  updateLabel = document.createElement("div");
  updateLabel.style.cssText =
    "font-size:9px;color:#7188a2;margin-top:10px;";
  updateLabel.textContent = "Waiting for Physika...";
  statusCard.appendChild(updateLabel);
}

function updateStatusRow(key, component) {
  const row = componentList?.querySelector(`[data-component="${key}"]`);
  const valueElement = row?.querySelector("strong");

  if (!valueElement) return;

  const value = Number(component?.value);

  if (!Number.isFinite(value)) {
    valueElement.textContent = "INVALID";
    valueElement.style.color = "#ff8585";
    return;
  }

  valueElement.textContent = value.toFixed(3);

  if (value <= 0.001) {
    valueElement.style.color = "#ff8585";
  } else if (value < 0.999) {
    valueElement.style.color = "#d9b879";
  } else {
    valueElement.style.color = "#50cba0";
  }
}
function setComponentAppearance(key, value) {
  const group = componentGroups.get(key);
  if (!group) return;

  const level = Math.max(0, Math.min(1, Number(value) || 0));

  group.traverse((child) => {
    if (!child.isMesh || child.userData.thermalIndicator) return;

    if (!child.userData.baseMaterial) {
      const base = child.material.clone();
      const partial = base.clone();
      const missing = base.clone();

      if (missing.color) missing.color.set(0x596779);
      if (missing.emissive) missing.emissive.set(0x170707);

      partial.transparent = true;
      partial.depthWrite = false;

      missing.transparent = true;
      missing.depthWrite = false;
      missing.opacity = 0.18;

      child.userData.baseMaterial = base;
      child.userData.partialMaterial = partial;
      child.userData.missingMaterial = missing;
    }

    if (level <= 0.001) {
      child.material = child.userData.missingMaterial;
    } else if (level >= 0.999) {
      child.material = child.userData.baseMaterial;
    } else {
      const partial = child.userData.partialMaterial;
      partial.opacity = 0.18 + 0.82 * level;
      child.material = partial;
    }
  });

  group.userData.physikaValue = level;
  group.userData.physikaPresent = level > 0.001;
}

const thermalCoolColor = new THREE.Color(0x42c8ec);
const thermalWarmColor = new THREE.Color(0xffa34a);

function updateThermalIndicators(thermal) {
  const entries = [
    ["chamber", thermalIndicatorMeshes.chamber, thermal?.chamber?.state_next],
    ["nozzle", thermalIndicatorMeshes.nozzle, thermal?.nozzle?.state_next]
  ];

  for (const [key, indicator, rawValue] of entries) {
    const value = Number(rawValue);
    const label = thermalOverlayLabels[key];

    if (!Number.isFinite(value)) {
      indicator.group.visible = false;
      label.element.style.visibility = "hidden";
      continue;
    }

    const level = Math.max(0, Math.min(1, value));
    const color = thermalCoolColor.clone().lerp(thermalWarmColor, level);
    const cssColor = color.getStyle();

    indicator.glow.material.color.copy(color);
    indicator.glow.material.opacity = 0.07 + 0.13 * level;

    indicator.core.material.color.copy(color);
    indicator.core.material.emissive.copy(color);
    indicator.core.material.emissiveIntensity = 0.45 + 0.85 * level;
    indicator.core.material.opacity = 0.55 + 0.30 * level;

    indicator.marker.material.emissive.copy(color);
    indicator.marker.material.emissiveIntensity = 1.0 + 1.2 * level;

    const angle = (Math.PI * 2 * level) - Math.PI / 2;
    const x = indicator.radius * Math.cos(angle);
    const secondAxis = indicator.radius * Math.sin(angle);

    if (indicator.orientation === "front") {
      indicator.marker.position.set(x, secondAxis, 0);
    } else {
      indicator.marker.position.set(x, 0, secondAxis);
    }

    indicator.marker.scale.setScalar(0.9 + 0.25 * level);
    indicator.group.userData.normalizedState = level;
    indicator.group.visible = true;

    // The DOM readout uses precisely the same Physika value as the halo.
    label.element.textContent = `${label.title} | ${level.toFixed(3)}`;
    label.element.style.color = cssColor;
    label.element.style.borderColor = cssColor;
    label.element.style.boxShadow = `0 0 12px ${cssColor}`;
    label.element.style.visibility = "visible";
    label.element.style.opacity = "1";
  }
}

let polling = false;
async function refreshPhysika() {
  if (polling) return;
  polling = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/state`, {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Physika API returned HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.connected || !data.components) {
      throw new Error("Physika state response is incomplete");
    }

    const c = data.components;

    // Every monitored 3D assembly is controlled by the real
    // component-presence output returned by the Physika runtime.
    for (const [key] of componentDefinitions) {
      if (!c[key]) throw new Error(`Missing Physika component: ${key}`);

      updateStatusRow(key, c[key]);

      if (key !== "architecture_complete") {
        setComponentAppearance(key, c[key].value);
      }
    }

    // Display the connectivity values calculated by Physika.
    if (!data.calculated) {
      throw new Error("Physika response has no calculated connectivity outputs.");
    }

    if (!data.transport || !data.transport.lox || !data.transport.methane) {
      throw new Error("Physika response has no normalized transport outputs.");
    }

    // Preserve the existing connectivity-based audio response.
    const connectivityResults = {
      lox_chamber_connection: Number(data.calculated.lox_connectivity),
      methane_chamber_connection: Number(data.calculated.methane_connectivity)
    };

    updateAudioFromPhysika(
      connectivityResults.lox_chamber_connection,
      connectivityResults.methane_chamber_connection
    );

    updateAudioFromPhysika(
      connectivityResults.lox_chamber_connection,
      connectivityResults.methane_chamber_connection
    );

    // Moving path markers now use the normalized transport indices
    // calculated by the Physika transport-network model.
    const pathResults = {
      lox_chamber_connection: Number(data.transport.lox.normalized_transport_index),
      methane_chamber_connection: Number(data.transport.methane.normalized_transport_index)
    };

    for (const marker of movingMarkers) {
      const rawValue = pathResults[marker.pathKey];
      const level = Number.isFinite(rawValue)
        ? Math.max(0, Math.min(1, rawValue))
        : 0;

      marker.mesh.visible = markersActive && level > 0.001;
      marker.mesh.material.transparent = true;
      marker.mesh.material.opacity = level;
    }

    if (!data.thermal || !data.thermal.chamber || !data.thermal.nozzle) {
      throw new Error("Physika response has no normalized thermal outputs.");
    }

    // Thermal rings visualize the next normalized states calculated by Physika.
    updateThermalIndicators(data.thermal);

    if (connectionStatus) {
      connectionStatus.innerHTML =
        '<span class="pending-dot connected"></span> Live Physika connection';

      const dot = connectionStatus.querySelector(".pending-dot");
      if (dot) {
        dot.style.background = "#50cba0";
        dot.style.boxShadow = "0 0 10px #50cba0";
      }
    }

    if (statusDescription) {
      statusDescription.textContent =
        "Live normalized component states from the Physika runtime. " +
        "Moving path markers visualize normalized transport-network indices, not actual propellant flow. " +
        "Thermal rings visualize dimensionless state-response indicators, not physical temperatures or heat-transfer predictions.";
    }

    if (updateLabel) {
      updateLabel.textContent =
        `Source: ${data.source} | Updated: ` +
        new Date(data.generated_at).toLocaleTimeString();
    }


    console.log("[Physika] Frontend updated from actual model:", c);

  } catch (error) {
    console.error("[Physika frontend]", error);

    if (connectionStatus) {
      connectionStatus.textContent = "Physika connection unavailable";
      connectionStatus.style.color = "#ff8585";
    }

    if (updateLabel) updateLabel.textContent = error.message;

  } finally {
    polling = false;
  }
}

// ------------------------------------------------------------

// ============================================================
// PHYSIKA SCENARIO CONTROLS
// Browser sends inputs. Physika performs all calculations.
// ============================================================

const physikaInputDefinitions = [
  ["lox_preburner_input", "LOX preburner"],
  ["lox_turbomachinery_input", "LOX turbomachinery"],
  ["lox_connection_input", "LOX chamber connection"],
  ["methane_preburner_input", "Methane preburner"],
  ["methane_turbomachinery_input", "Methane turbomachinery"],
  ["methane_connection_input", "Methane chamber connection"],
  ["main_chamber_input", "Main chamber"]
];

const physikaDraft = {};
let physikaRequestRunning = false;

const physikaControlCard = document.createElement("section");
physikaControlCard.className = "info-card";
physikaControlCard.id = "physika-scenario-controls";

physikaControlCard.innerHTML = `
  <div class="eyebrow">PHYSIKA EXPERIMENT CONTROLS</div>
  <h3>Engine architecture inputs</h3>

  <p style="color:#d9b879;font-size:10px;line-height:1.6">
    Adjust component inputs from 0.00 to 1.00.
    Press Run in Physika to execute the .phyk model.
  </p>

  <div id="physika-input-list"></div>

  <button id="physika-run-scenario"
    class="control-button primary" style="margin-top:14px">
    Run in Physika
  </button>

  <button id="physika-load-scenario" class="control-button">
    Load current Physika inputs
  </button>

  <button id="physika-reset-scenario" class="control-button">
    Reset inputs to 1.00
  </button>

  <div id="physika-scenario-message"
    style="font-size:10px;color:#9eb6cf;line-height:1.7;margin-top:10px">
    Loading current Physika scenario...
  </div>

  <div style="border-top:1px solid #20364f;margin-top:12px;padding-top:12px">
    <div class="eyebrow">CALCULATED BY PHYSIKA</div>
    <div id="physika-calculated-results"
      style="font-size:11px;line-height:2;color:#9eb6cf;margin-top:8px">
      Waiting for execution...
    </div>
  </div>

  <p style="font-size:9px;color:#718ba5;line-height:1.6;margin-top:12px">
    Connectivity outputs are qualitative architecture metrics.
    Moving path markers visualize normalized transport-network indices, not actual propellant flow. Thermal rings show dimensionless state-response indicators, not physical temperatures or heat-transfer predictions.
  </p>
`;

const scenarioSidebar = document.querySelector(".sidebar");

if (scenarioSidebar) {
  scenarioSidebar.prepend(physikaControlCard);
} else {
  container.parentElement.appendChild(physikaControlCard);
}

const inputList = document.getElementById("physika-input-list");
const scenarioMessage = document.getElementById("physika-scenario-message");
const calculatedResults = document.getElementById("physika-calculated-results");
const runScenarioButton = document.getElementById("physika-run-scenario");

const inputElements = {};

const controlStyle = document.createElement("style");
controlStyle.textContent = `
  #physika-scenario-controls {
    border-color: #416482;
  }

  #physika-input-list .physika-input-row {
    padding: 10px 0;
    border-bottom: 1px solid #20364f;
  }

  #physika-input-list .physika-input-heading {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    color: #b7cce0;
    font-size: 10px;
  }

  #physika-input-list .physika-input-heading strong {
    color: #75c4ff;
    font-variant-numeric: tabular-nums;
  }

  #physika-input-list input {
    width: 100%;
    margin: 9px 0 0;
    accent-color: #49aaff;
    cursor: pointer;
  }

  #physika-scenario-controls button:disabled {
    opacity: .5;
    cursor: wait;
  }
`;
document.head.appendChild(controlStyle);

function updatePhysikaInput(key, value) {
  physikaDraft[key] = Number(value);

  const output = document.getElementById(`physika-value-${key}`);
  if (output) output.textContent = physikaDraft[key].toFixed(2);
}

for (const [key, label] of physikaInputDefinitions) {
  physikaDraft[key] = 1.0;

  const row = document.createElement("div");
  row.className = "physika-input-row";

  row.innerHTML = `
    <div class="physika-input-heading">
      <label for="physika-input-${key}">${label}</label>
      <strong id="physika-value-${key}">1.00</strong>
    </div>
    <input
      id="physika-input-${key}"
      type="range"
      min="0"
      max="1"
      step="0.05"
      value="1"
    >
  `;

  inputList.appendChild(row);

  const input = row.querySelector("input");
  inputElements[key] = input;

  input.addEventListener("input", () => {
    updatePhysikaInput(key, input.value);
    scenarioMessage.textContent =
      "Inputs changed. Press Run in Physika to execute this scenario.";
  });
}

function loadInputsIntoControls(inputs) {
  for (const [key] of physikaInputDefinitions) {
    const value = Number(inputs[key]);

    if (!Number.isFinite(value)) continue;

    physikaDraft[key] = value;
    inputElements[key].value = value;
    document.getElementById(`physika-value-${key}`).textContent =
      value.toFixed(2);
  }
}

function showPhysikaCalculatedResults(data) {
  const calculated = data.calculated;

  if (!calculated) {
    calculatedResults.textContent = "No calculated outputs returned.";
    return;
  }

  const transport = data.transport || {};
  const thermal = data.thermal || {};

  const formatNumber = (value, digits = 3) => {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(digits) : "n/a";
  };

  const formatArray = (values) => {
    return Array.isArray(values)
      ? values.map(value => formatNumber(value)).join(", ")
      : "n/a";
  };

  const formatResidual = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number.toExponential(3) : "n/a";
  };

  const resultLines = [
    `LOX connectivity: ${formatNumber(calculated.lox_connectivity)}`,
    `Methane connectivity: ${formatNumber(calculated.methane_connectivity)}`,
    `Powerhead connectivity: ${formatNumber(calculated.powerhead_connectivity)}`,
    `Overall architecture: ${formatNumber(calculated.overall_connectivity)}`,
    `Nozzle component state: ${formatNumber(data.components?.nozzle?.value)}`
  ];

  resultLines.push(
    "",
    `NORMALIZED TRANSPORT NETWORK (${transport.units || "dimensionless"})`
  );

  if (transport.lox && transport.methane) {
    resultLines.push(
      "",
      "LOX PATH",
      `  Normalized transport index: ${formatNumber(transport.lox.normalized_transport_index)}`,
      `  Node potentials: ${formatArray(transport.lox.node_potentials)}`,
      `  Segment transport: ${formatArray(transport.lox.segment_transport)}`,
      `  Continuity residual squared: ${formatResidual(transport.lox.continuity_residual_sq)}`,
      "",
      "METHANE PATH",
      `  Normalized transport index: ${formatNumber(transport.methane.normalized_transport_index)}`,
      `  Node potentials: ${formatArray(transport.methane.node_potentials)}`,
      `  Segment transport: ${formatArray(transport.methane.segment_transport)}`,
      `  Continuity residual squared: ${formatResidual(transport.methane.continuity_residual_sq)}`,
      "",
      `Overall normalized transport index: ${formatNumber(transport.overall_transport_index)}`
    );
  } else {
    resultLines.push("Transport outputs unavailable.");
  }

  resultLines.push(
    "",
    `NORMALIZED THERMAL RESPONSE (${thermal.units || "dimensionless"})`
  );

  if (thermal.chamber && thermal.nozzle) {
    resultLines.push(
      "",
      "CHAMBER",
      `  Current normalized state: ${formatNumber(thermal.inputs?.chamber_state_current)}`,
      `  Target normalized state: ${formatNumber(thermal.inputs?.chamber_state_target)}`,
      `  Next normalized state: ${formatNumber(thermal.chamber.state_next)}`,
      `  Remaining headroom: ${formatNumber(thermal.chamber.remaining_headroom)}`,
      `  Response gap squared: ${formatResidual(thermal.chamber.response_gap_sq)}`,
      "",
      "NOZZLE",
      `  Current normalized state: ${formatNumber(thermal.inputs?.nozzle_state_current)}`,
      `  Target normalized state: ${formatNumber(thermal.inputs?.nozzle_state_target)}`,
      `  Next normalized state: ${formatNumber(thermal.nozzle.state_next)}`,
      `  Remaining headroom: ${formatNumber(thermal.nozzle.remaining_headroom)}`,
      `  Response gap squared: ${formatResidual(thermal.nozzle.response_gap_sq)}`,
      "",
      `Overall normalized thermal state index: ${formatNumber(thermal.overall_thermal_state_index)}`,
      `Overall response gap squared: ${formatResidual(thermal.overall_response_gap_sq)}`
    );
  } else {
    resultLines.push("Thermal response outputs unavailable.");
  }

  resultLines.push(
    "",
    "Note: Thermal outputs are dimensionless state-response indicators,",
    "not physical temperatures or heat-transfer predictions.",
    "Transport indices are model outputs, not actual propellant flow."
  );

  calculatedResults.textContent = resultLines.join("\n");
  calculatedResults.style.whiteSpace = "pre-line";
}
async function loadCurrentPhysikaInputs() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/state`, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`Physika API returned HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.connected || !data.inputs) {
      throw new Error("Current Physika inputs were not returned.");
    }

    loadInputsIntoControls(data.inputs);
    showPhysikaCalculatedResults(data);

    scenarioMessage.textContent =
      `Loaded inputs from ${data.model}.`;

  } catch (error) {
    scenarioMessage.textContent = `Could not load Physika inputs: ${error.message}`;
    console.error("[Physika scenario load]", error);
  }
}

async function executeScenarioInPhysika() {
  if (physikaRequestRunning) return;

  physikaRequestRunning = true;
  runScenarioButton.disabled = true;
  runScenarioButton.textContent = "Executing Physika...";

  scenarioMessage.textContent = "Sending inputs to the Physika runtime...";

  try {
    const response = await fetch(`${API_BASE_URL}/api/scenario`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        inputs: { ...physikaDraft }
      })
    });

    const data = await response.json();

    if (!response.ok || !data.connected) {
      throw new Error(data.error || `Physika returned HTTP ${response.status}`);
    }

    // Display the values returned by the actual Physika execution.
    loadInputsIntoControls(data.inputs);
    showPhysikaCalculatedResults(data);

    scenarioMessage.textContent =
      `Physika executed successfully: ${data.model}`;

    // Reload the GET state so the component monitor and 3D scene
    // use the exact state stored by the Physika bridge.
    await refreshPhysika();

  } catch (error) {
    scenarioMessage.textContent = `Physika execution failed: ${error.message}`;
    console.error("[Physika scenario execution]", error);

  } finally {
    physikaRequestRunning = false;
    runScenarioButton.disabled = false;
    runScenarioButton.textContent = "Run in Physika";
  }
}

runScenarioButton.addEventListener("click", executeScenarioInPhysika);

document.getElementById("physika-load-scenario")
  .addEventListener("click", loadCurrentPhysikaInputs);

document.getElementById("physika-reset-scenario")
  .addEventListener("click", () => {
    const allOn = Object.fromEntries(
      physikaInputDefinitions.map(([key]) => [key, 1.0])
    );

    loadInputsIntoControls(allOn);

    scenarioMessage.textContent =
      "Inputs set to 1.00. Press Run in Physika to execute.";
  });

// Read the saved scenario when the page loads.
loadCurrentPhysikaInputs();

// ============================================================
// END PHYSIKA SCENARIO CONTROLS
// ============================================================

// Responsive rendering
// ------------------------------------------------------------

function resizeRenderer() {
  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 500);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

window.addEventListener("resize", resizeRenderer);

if (typeof ResizeObserver !== "undefined") {
  const observer = new ResizeObserver(resizeRenderer);
  observer.observe(container);
}

resizeRenderer();

// ------------------------------------------------------------
// Animation loop
// ------------------------------------------------------------

const clock = new THREE.Clock();
let markerTime = 0;

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);

  if (markersActive) {
    markerTime += delta * (window.__everestScenarioFlowSpeed ?? 1);

    for (const marker of movingMarkers) {
      if (!marker.mesh.visible) continue;

      const factor = marker.mesh.userData.scenarioFactor ?? 1;
      const t = (markerTime * 0.36 * factor + marker.offset) % 1;
      marker.mesh.position.copy(marker.curve.getPoint(t));
    }
  }

  controls.update();

  if (selectedHelper) selectedHelper.update();

  updateThermalOverlayPositions();

  renderer.render(scene, camera);
}

animate();


// ============================================================

// ============================================================

// Execute immediately and then periodically.
refreshPhysika();
setInterval(refreshPhysika, 2500);

console.log("[EVEREST] Three.js renderer initialized.");
console.log("[EVEREST] Component groups:", [...componentGroups.keys()]);

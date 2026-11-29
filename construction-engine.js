import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  STUDIO,
  PAINT_SPEC,
  ELECTRICAL_SPEC,
  CEILING_ACOUSTIC_SPEC,
  WALL_ACOUSTIC_SPEC,
  FLOOR_SPEC,
  AC_SPEC,
} from './construction-data.js';

// Coordinate transform: Studio (X:0..5.90 A2->A1, Y:0..3.60 B1->B2, Z:0..2.90 floor->ceil)
// -> Three.js (x: X - L/2, y: Z, z: Y - W/2)
export function toWorld(x, y, z) {
  return new THREE.Vector3(x - STUDIO.L / 2, z, y - STUDIO.W / 2);
}

function makeTextSprite(text, bg = 'rgba(24, 32, 44, 0.88)', fg = '#ffffff', fontSize = 26) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif`;
  const padX = 18;
  const padY = 10;
  const metrics = ctx.measureText(text);
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = Math.ceil(fontSize + padY * 2);

  ctx.fillStyle = bg;
  const r = 10;
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, canvas.height, r);
  ctx.fill();

  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif`;
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  const scale = 0.0042;
  sprite.scale.set(canvas.width * scale, canvas.height * scale, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function makeWoodFloorTexture(dark = true) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = dark ? '#5A3E2B' : '#D5C3AE';
  ctx.fillRect(0, 0, 512, 512);

  // Longitudinal planks along X (horizontal in texture UV)
  const plankH = 32;
  const shades = dark
    ? ['#4E3524', '#5A3E2B', '#644632', '#523827', '#5E422F']
    : ['#D6C4AF', '#CEB9A2', '#DCCBB7', '#C9B49D', '#D2C0AA'];

  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    const offset = (row * 137) % 256;
    for (let seg = -1; seg < 4; seg++) {
      const x = seg * 256 + offset;
      ctx.fillStyle = shades[(row + seg + 10) % shades.length];
      ctx.fillRect(x, y, 255, plankH - 1);
      // Subtle wood grain
      ctx.strokeStyle = dark ? 'rgba(30, 18, 10, 0.16)' : 'rgba(110, 85, 60, 0.12)';
      ctx.lineWidth = 1;
      for (let g = 4; g < plankH; g += 7) {
        ctx.beginPath();
        ctx.moveTo(x, y + g);
        ctx.lineTo(x + 255, y + g + ((row % 2) ? 1 : -1));
        ctx.stroke();
      }
      // End joint
      ctx.strokeStyle = dark ? 'rgba(20, 12, 6, 0.45)' : 'rgba(120, 100, 80, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + plankH);
      ctx.stroke();
    }
    // Seam line
    ctx.strokeStyle = dark ? 'rgba(20, 12, 6, 0.45)' : 'rgba(120, 100, 80, 0.30)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.2);
  return tex;
}

function makeNoPaintHatchTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#D8BE9E';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(154, 52, 18, 0.42)';
  ctx.lineWidth = 6;
  for (let i = -256; i < 512; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export class StudioConstructionViewer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.mode = options.mode || 'all'; // 'all' | 'paint' | 'electrical' | 'ceiling-acoustic' | 'floor' | 'ac'
    this.autoHideWall = true;
    this.showLabels = true;
    this.layers = {};
    this.wallTagged = []; // { mesh, wallKey }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#f4f6f8');

    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 520;
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.05, 60);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxDistance = 16;
    this.controls.minDistance = 1.2;

    this._setupLights();
    this._buildAllLayers();
    this.setCameraPreset(options.defaultCamera || 'iso');

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._animate();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdce3ec, 1.05);
    this.scene.add(hemi);

    const dir1 = new THREE.DirectionalLight(0xffffff, 0.72);
    dir1.position.set(4.5, 7.5, 5.5);
    dir1.castShadow = true;
    dir1.shadow.mapSize.set(1024, 1024);
    this.scene.add(dir1);

    const dir2 = new THREE.DirectionalLight(0xf1f5f9, 0.38);
    dir2.position.set(-5.0, 4.0, -4.5);
    this.scene.add(dir2);

    // Subtle ground grid outside room
    const grid = new THREE.GridHelper(12, 24, 0xd8dee6, 0xe8edf3);
    grid.position.y = -0.015;
    this.scene.add(grid);
  }

  _addBox(group, sx, sy, sz, cx, cy, cz, mat, edgeColor = null, wallKey = null) {
    // sx along X (L), sy along Y (W), sz along Z (H)
    const geo = new THREE.BoxGeometry(sx, sz, sy);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(toWorld(cx, cy, cz));
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    if (edgeColor !== null) {
      const edges = new THREE.EdgesGeometry(geo);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.45 })
      );
      mesh.add(line);
    }
    group.add(mesh);
    if (wallKey) {
      this.wallTagged.push({ mesh, wallKey, baseOpacity: mat.opacity ?? 1 });
    }
    return mesh;
  }

  _buildAllLayers() {
    this.layers.shell = new THREE.Group();
    this.layers.electrical = new THREE.Group();
    this.layers.ceilingAcoustic = new THREE.Group();
    this.layers.ac = new THREE.Group();
    this.layers.wallAcousticRef = new THREE.Group();
    this.layers.labels = new THREE.Group();

    Object.values(this.layers).forEach((g) => this.scene.add(g));

    this._buildShell();
    this._buildElectrical();
    this._buildCeilingAcoustic();
    this._buildAC();
    this._buildWallAcousticRef();

    // Default visibility per trade mode
    if (this.mode === 'paint') {
      this.setLayerVisible('electrical', false);
      this.setLayerVisible('ceilingAcoustic', false);
      this.setLayerVisible('ac', false);
      this.setLayerVisible('wallAcousticRef', false);
    } else if (this.mode === 'electrical') {
      this.setLayerVisible('electrical', true);
      this.setLayerVisible('ceilingAcoustic', true); // reference
      this.setLayerVisible('ac', true);              // reference
      this.setLayerVisible('wallAcousticRef', true); // reference
    } else if (this.mode === 'ceiling-acoustic') {
      this.setLayerVisible('electrical', true);      // reference for tracks
      this.setLayerVisible('ceilingAcoustic', true);
      this.setLayerVisible('ac', false);
      this.setLayerVisible('wallAcousticRef', false);
    } else if (this.mode === 'wall-acoustic') {
      this.setLayerVisible('electrical', true);      // reference for outlets/switches
      this.setLayerVisible('ceilingAcoustic', true); // reference for A1 45-deg slant edge
      this.setLayerVisible('ac', true);              // reference for A2 AC clearance
      this.setLayerVisible('wallAcousticRef', true);
    } else if (this.mode === 'floor') {
      this.setLayerVisible('electrical', false);
      this.setLayerVisible('ceilingAcoustic', false);
      this.setLayerVisible('ac', false);
      this.setLayerVisible('wallAcousticRef', false);
    } else if (this.mode === 'ac') {
      this.setLayerVisible('electrical', true);      // reference for P-AC and tracks
      this.setLayerVisible('ceilingAcoustic', true); // reference
      this.setLayerVisible('ac', true);
      this.setLayerVisible('wallAcousticRef', true); // reference for A2 left panel
    } else {
      // 'all' overview hub
      this.setLayerVisible('electrical', true);
      this.setLayerVisible('ceilingAcoustic', true);
      this.setLayerVisible('ac', true);
      this.setLayerVisible('wallAcousticRef', false);
    }
  }

  _buildShell() {
    const g = this.layers.shell;
    const { L, W, H, beamA1, beamA2, a1, a2 } = STUDIO;
    const t = 0.08;

    const isPaint = this.mode === 'paint';
    const isFloor = this.mode === 'floor';

    const ceilMat = new THREE.MeshStandardMaterial({
      color: isPaint || this.mode === 'all' || this.mode === 'floor' ? PAINT_SPEC.ceilingColor : '#d9e3e8',
      roughness: 0.9,
      transparent: true,
      opacity: 1,
    });
    const wallMat = (key) =>
      new THREE.MeshStandardMaterial({
        color: isPaint || this.mode === 'all' || this.mode === 'floor' ? PAINT_SPEC.wallColor : '#f7f8fa',
        roughness: 0.92,
        transparent: true,
        opacity: 1,
      });

    const woodMat = isPaint
      ? new THREE.MeshStandardMaterial({
          map: makeNoPaintHatchTexture(),
          roughness: 0.85,
          transparent: true,
          opacity: 1,
        })
      : new THREE.MeshStandardMaterial({
          color: '#d8c3a5',
          roughness: 0.88,
          transparent: true,
          opacity: 1,
        });

    const doorMat = new THREE.MeshStandardMaterial({
      color: '#5b4638',
      roughness: 0.65,
      transparent: true,
      opacity: 1,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: makeWoodFloorTexture(isFloor || this.mode === 'all'),
      roughness: isFloor ? 0.62 : 0.82,
    });

    // Floor
    this._addBox(g, L, W, 0.04, L / 2, W / 2, -0.02, floorMat, 0x94a3b8);

    // Ceiling
    this._addBox(g, L, W, 0.06, L / 2, W / 2, H + 0.03, ceilMat.clone(), 0x64748b, 'CEIL');

    // Concrete beams (painted Morandi blue same as ceiling)
    const beamMatA1 = ceilMat.clone();
    this._addBox(
      g,
      beamA1.width,
      W,
      beamA1.depth,
      (beamA1.xStart + beamA1.xEnd) / 2,
      W / 2,
      beamA1.zBottom + beamA1.depth / 2,
      beamMatA1,
      0x475569,
      'CEIL'
    );

    const beamMatA2 = ceilMat.clone();
    this._addBox(
      g,
      beamA2.width,
      W,
      beamA2.depth,
      beamA2.width / 2,
      W / 2,
      beamA2.zBottom + beamA2.depth / 2,
      beamMatA2,
      0x475569,
      'A2'
    );

    // B1 left wall (y = 0)
    this._addBox(g, L, t, H, L / 2, -t / 2, H / 2, wallMat('B1'), 0x94a3b8, 'B1');
    // B2 right wall (y = W)
    this._addBox(g, L, t, H, L / 2, W + t / 2, H / 2, wallMat('B2'), 0x94a3b8, 'B2');

    // A2 entrance wall (x = 0) segmented accurately
    // Left solid wall (y=0..1.20, z=0..2.555)
    this._addBox(g, t, a2.leftSolidEndY, a2.winZTop, -t / 2, a2.leftSolidEndY / 2, a2.winZTop / 2, wallMat('A2'), 0x94a3b8, 'A2');
    // Below window solid wall (y=1.20..2.70, z=0..0.955)
    this._addBox(
      g,
      t,
      a2.winW,
      a2.winZBottom,
      -t / 2,
      a2.winStartY + a2.winW / 2,
      a2.winZBottom / 2,
      wallMat('A2'),
      0x94a3b8,
      'A2'
    );
    // Sealed double window wood board (y=1.20..2.70, z=0.955..2.555)
    this._addBox(
      g,
      0.04,
      a2.winW,
      a2.winZTop - a2.winZBottom,
      -0.02,
      a2.winStartY + a2.winW / 2,
      (a2.winZBottom + a2.winZTop) / 2,
      woodMat.clone(),
      0x9a3412,
      'A2'
    );
    // Transom sealed wood board above door (y=2.70..3.506, z=2.065..2.560)
    this._addBox(
      g,
      0.04,
      a2.transomW,
      a2.transomZTop - a2.transomZBottom,
      -0.02,
      a2.transomStartY + a2.transomW / 2,
      (a2.transomZBottom + a2.transomZTop) / 2,
      woodMat.clone(),
      0x9a3412,
      'A2'
    );
    // Outward-opening aluminum entrance door (hinge at x=0, y=3.60, opened 45 deg outward)
    const doorPivot = new THREE.Group();
    doorPivot.position.copy(toWorld(0, a2.doorEndY, 0));
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.045, a2.doorH, a2.doorW), doorMat);
    doorMesh.position.set(0, a2.doorH / 2, -a2.doorW / 2);
    doorPivot.add(doorMesh);
    doorPivot.rotation.y = Math.PI * 0.25; // opens outward (-X direction)
    g.add(doorPivot);
    this.wallTagged.push({ mesh: doorMesh, wallKey: 'A2', baseOpacity: 1 });

    // A1 rear sealed wall (x = L) segmented accurately
    // Left solid wall (y=0..0.695, z=0..2.90)
    this._addBox(g, t, a1.leftSolidEndY, H, L + t / 2, a1.leftSolidEndY / 2, H / 2, wallMat('A1'), 0x94a3b8, 'A1');
    // Below window solid wall (y=0.695..2.715, z=0..1.035)
    const a1WinTotalW = a1.winLeftW + a1.winRightW;
    this._addBox(
      g,
      t,
      a1WinTotalW,
      a1.winZBottom,
      L + t / 2,
      a1.winLeftStartY + a1WinTotalW / 2,
      a1.winZBottom / 2,
      wallMat('A1'),
      0x94a3b8,
      'A1'
    );
    // Sealed window wood boards (left + right)
    this._addBox(
      g,
      0.04,
      a1WinTotalW,
      a1.winZTop - a1.winZBottom,
      L + 0.02,
      a1.winLeftStartY + a1WinTotalW / 2,
      (a1.winZBottom + a1.winZTop) / 2,
      woodMat.clone(),
      0x9a3412,
      'A1'
    );
    // Sealed door wood board (z=0.46..2.90)
    this._addBox(
      g,
      0.04,
      a1.doorW,
      a1.doorBoardZTop - a1.doorBoardZBottom,
      L + 0.02,
      a1.doorStartY + a1.doorW / 2,
      (a1.doorBoardZBottom + a1.doorBoardZTop) / 2,
      woodMat.clone(),
      0x9a3412,
      'A1'
    );
    // Exposed lower aluminum door (z=0..0.46)
    this._addBox(
      g,
      0.04,
      a1.doorW,
      a1.doorBoardZBottom,
      L + 0.02,
      a1.doorStartY + a1.doorW / 2,
      a1.doorBoardZBottom / 2,
      doorMat.clone(),
      0x334155,
      'A1'
    );

    // Floor direction arrows when in floor mode
    if (isFloor) {
      const arrowMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.78 });
      [1.0, 1.8, 2.6].forEach((yPos) => {
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.008, 0.05), arrowMat);
        shaft.position.copy(toWorld(2.95, yPos, 0.01));
        g.add(shaft);
      });
      this._addLabel('長向鋪設方向 (590 cm)', 2.95, 1.80, 0.20, 'rgba(124, 74, 45, 0.92)');
      this._addLabel('A2 外開門檻收邊', 0.25, 3.15, 0.22, 'rgba(24, 32, 44, 0.88)');
      this._addLabel('A1 原鋁門底緣收邊', 5.65, 3.15, 0.22, 'rgba(24, 32, 44, 0.88)');
    }

    if (isPaint) {
      this._addLabel('天花板＋橫梁：莫蘭迪藍 N206-6', 2.60, 1.80, 2.75, 'rgba(74, 112, 130, 0.95)');
      this._addLabel('四面實牆：百合白 #4092', 2.80, 0.25, 1.45, 'rgba(24, 32, 44, 0.86)');
      this._addLabel('木板封窗：不上漆', 5.65, 1.70, 1.95, 'rgba(154, 52, 18, 0.92)');
      this._addLabel('木板封窗：不上漆', 0.25, 1.95, 1.75, 'rgba(154, 52, 18, 0.92)');
    }

    // Wall compass tags near floor edges
    this._addLabel('A2 入口牆 (X=0)', 0.18, 1.80, 0.14, 'rgba(24,32,44,0.72)', '#fff', 20);
    this._addLabel('A1 後封牆 (X=590cm)', 5.72, 1.80, 0.14, 'rgba(24,32,44,0.72)', '#fff', 20);
    this._addLabel('B1 左長牆 (Y=0)', 2.95, 0.16, 0.14, 'rgba(24,32,44,0.72)', '#fff', 20);
    this._addLabel('B2 右長牆 (Y=360cm)', 2.95, 3.44, 0.14, 'rgba(24,32,44,0.72)', '#fff', 20);
  }

  _buildElectrical() {
    const g = this.layers.electrical;
    const isPrimary = this.mode === 'electrical' || this.mode === 'all';
    const op = isPrimary ? 1.0 : 0.42;

    const trackMat = new THREE.MeshStandardMaterial({
      color: isPrimary ? '#d97706' : '#64748b',
      roughness: 0.4,
      transparent: op < 1,
      opacity: op,
    });

    const fixtureMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.45,
      transparent: op < 1,
      opacity: op,
    });

    const conduitMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.5,
      transparent: op < 1,
      opacity: op,
    });

    // Tracks
    ELECTRICAL_SPEC.tracks.forEach((tr) => {
      const dx = Math.abs(tr.x2 - tr.x1);
      const dy = Math.abs(tr.y2 - tr.y1);
      const cx = (tr.x1 + tr.x2) / 2;
      const cy = (tr.y1 + tr.y2) / 2;
      const sx = Math.max(dx, 0.04);
      const sy = Math.max(dy, 0.04);
      this._addBox(g, sx, sy, 0.025, cx, cy, STUDIO.H - 0.015, trackMat, 0x92400e);

      if (isPrimary) {
        this._addLabel(
          `${tr.id} ${tr.name.split('（')[0]} (${tr.lengthCm}cm)`,
          cx,
          cy,
          STUDIO.H - 0.16,
          'rgba(217, 119, 6, 0.92)'
        );
      }
    });

    // Fixtures on main tracks (linear bars + spotlights)
    [1.30, 3.25].forEach((fx) => {
      [0.70, 2.90].forEach((fy) => {
        this._addBox(g, 1.0, 0.055, 0.05, fx, fy, STUDIO.H - 0.055, fixtureMat);
      });
    });

    // Surface conduits (EMT) along wall perimeter at z=0.35m (outlets) and ceiling feed
    if (isPrimary || this.mode === 'ac') {
      const addPipe = (x1, y1, z1, x2, y2, z2, mat = conduitMat) => {
        const p1 = toWorld(x1, y1, z1);
        const p2 = toWorld(x2, y2, z2);
        const dist = p1.distanceTo(p2);
        if (dist < 0.005) return;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, dist, 8), mat);
        cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
        g.add(cyl);
      };

      // Feed from A2 top corner to SW1 & tracks
      addPipe(0.20, 3.58, 1.20, 0.20, 3.58, 2.86);
      addPipe(0.20, 3.58, 2.86, 0.45, 2.90, 2.86);
      addPipe(0.45, 2.90, 2.86, 0.45, 0.70, 2.86);
      // Horizontal perimeter conduit for 110V outlets at z=0.35m
      addPipe(0.02, 0.60, 0.35, 0.02, 0.02, 0.35);
      addPipe(0.02, 0.02, 0.35, 4.60, 0.02, 0.35);
      addPipe(0.20, 3.58, 1.20, 0.20, 3.58, 0.35);
      addPipe(0.20, 3.58, 0.35, 4.50, 3.58, 0.35);
    }

    // Switches
    ELECTRICAL_SPEC.switches.forEach((sw) => {
      const mat = new THREE.MeshStandardMaterial({
        color: sw.isLegacy ? '#94a3b8' : '#dc2626',
        roughness: 0.4,
      });
      this._addBox(g, 0.08, 0.03, 0.13, sw.x, sw.y - 0.015, sw.z, mat, 0x7f1d1d);
      if (isPrimary) {
        this._addLabel(
          `${sw.id} ${sw.isLegacy ? '原舊開關' : '三迴路開關 (120cm)'}`,
          sw.x,
          sw.y - 0.18,
          sw.z + 0.14,
          sw.isLegacy ? 'rgba(100, 116, 139, 0.85)' : 'rgba(220, 38, 38, 0.92)'
        );
      }
    });

    // Outlets
    ELECTRICAL_SPEC.outlets.forEach((o) => {
      const isAC = o.id === 'P-AC';
      if (!isPrimary && !(this.mode === 'ac' && isAC)) return;
      const mat = new THREE.MeshStandardMaterial({
        color: isAC ? '#0284c7' : '#ea580c',
        roughness: 0.4,
      });
      const isAlongX = o.wall === 'B1' || o.wall === 'B2';
      const wBox = o.gangs.includes('四孔') ? 0.14 : 0.08;
      const ox = o.wall === 'A2' ? 0.02 : o.x;
      const oy = o.wall === 'B1' ? 0.02 : o.wall === 'B2' ? STUDIO.W - 0.02 : o.y;
      this._addBox(
        g,
        isAlongX ? wBox : 0.03,
        isAlongX ? 0.03 : wBox,
        0.12,
        ox,
        oy,
        o.z,
        mat,
        0x7c2d12
      );
      this._addLabel(
        `${o.id} (${o.voltage})`,
        ox + (o.wall === 'A2' ? 0.14 : 0),
        oy + (o.wall === 'B1' ? 0.16 : o.wall === 'B2' ? -0.16 : 0),
        o.z + 0.16,
        isAC ? 'rgba(2, 132, 199, 0.92)' : 'rgba(234, 88, 12, 0.92)',
        '#ffffff',
        22
      );
    });
  }

  _buildCeilingAcoustic() {
    const g = this.layers.ceilingAcoustic;
    const isPrimary = this.mode === 'ceiling-acoustic' || this.mode === 'all';
    const op = isPrimary ? 0.96 : 0.32;

    const cloudMat = new THREE.MeshStandardMaterial({
      color: isPrimary ? '#3b82f6' : '#94a3b8',
      roughness: 0.85,
      transparent: op < 1,
      opacity: op,
    });
    const wrapMat = new THREE.MeshStandardMaterial({
      color: isPrimary ? '#0ea5e9' : '#94a3b8',
      roughness: 0.85,
      transparent: op < 1,
      opacity: op,
    });
    const slantMat = new THREE.MeshStandardMaterial({
      color: isPrimary ? '#2563eb' : '#64748b',
      roughness: 0.85,
      transparent: op < 1,
      opacity: op,
    });
    const wireMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: isPrimary ? 0.85 : 0.35 });

    const { cloudDrop, cloudThickness, cloudLenX, cloudLenY, clouds, beamWrapThickness, slantCorner } = CEILING_ACOUSTIC_SPEC;
    const cloudCenterZ = STUDIO.H - cloudDrop - cloudThickness / 2;

    // 6 hanging clouds + 24 steel suspension cables
    clouds.forEach((c) => {
      this._addBox(g, cloudLenX, cloudLenY, cloudThickness, c.cx, c.cy, cloudCenterZ, cloudMat, 0x1e3a8a);
      const dx = cloudLenX / 2 - 0.10;
      const dy = cloudLenY / 2 - 0.06;
      const pts = [];
      [
        [-dx, -dy],
        [-dx, dy],
        [dx, -dy],
        [dx, dy],
      ].forEach(([ox, oy]) => {
        pts.push(
          toWorld(c.cx + ox, c.cy + oy, STUDIO.H),
          toWorld(c.cx + ox, c.cy + oy, cloudCenterZ + cloudThickness / 2)
        );
      });
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    });

    // Rear beam 3-sided U-shape 5cm wrap
    const b = STUDIO.beamA1;
    const wt = beamWrapThickness;
    // Front face (facing A2)
    this._addBox(g, wt, STUDIO.W, b.depth + wt, b.xStart - wt / 2, STUDIO.W / 2, b.zBottom - wt + (b.depth + wt) / 2, wrapMat, 0x0369a1);
    // Back face (facing A1)
    this._addBox(g, wt, STUDIO.W, b.depth + wt, b.xEnd + wt / 2, STUDIO.W / 2, b.zBottom - wt + (b.depth + wt) / 2, wrapMat, 0x0369a1);
    // Bottom face
    this._addBox(g, b.width, STUDIO.W, wt, (b.xStart + b.xEnd) / 2, STUDIO.W / 2, b.zBottom - wt / 2, wrapMat, 0x0369a1);

    // A1 corner 45-degree slant traps (3 panels x 60 x 118 x 10 cm)
    const sq2 = Math.SQRT2;
    const halfFace = slantCorner.panelFaceWidth / 2;
    const halfThick = slantCorner.panelThickness / 2;
    // Center of 45-deg panel tucked against corner (x=5.90, z=2.90)
    const scX = STUDIO.L - (slantCorner.panelFaceWidth / (2 * sq2)) - halfThick / sq2;
    const scZ = STUDIO.H - (slantCorner.panelFaceWidth / (2 * sq2)) - halfThick / sq2;

    const yCenters = [0.61, 1.80, 2.99];
    yCenters.forEach((yc) => {
      const geo = new THREE.BoxGeometry(slantCorner.panelFaceWidth, slantCorner.panelThickness, slantCorner.panelLength);
      const mesh = new THREE.Mesh(geo, slantMat);
      mesh.position.copy(toWorld(scX, yc, scZ));
      // Rotate 45 deg around Z in studio -> around Z in Three.js? Wait: X=length, Y=height(Z), so tilt in X-Y plane is rotation.z = -PI/4
      mesh.rotation.z = -Math.PI / 4;
      const edges = new THREE.EdgesGeometry(geo);
      mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.6 })));
      g.add(mesh);
    });

    if (isPrimary) {
      this._addLabel('吸音雲 × 6 片 (垂降 18cm)', 3.28, 1.80, 2.48, 'rgba(37, 99, 235, 0.92)');
      this._addLabel('橫梁三面 5cm 包覆 (底高 250.5cm)', 4.75, 1.80, 2.34, 'rgba(14, 165, 233, 0.92)');
      this._addLabel('A1 頂角 45° 斜掛 × 3 (厚 10cm)', 5.55, 1.80, 2.42, 'rgba(30, 64, 175, 0.94)');
    }
  }

  _buildAC() {
    const g = this.layers.ac;
    const isPrimary = this.mode === 'ac' || this.mode === 'all';
    const op = isPrimary ? 1.0 : 0.45;

    const acMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.35,
      transparent: op < 1,
      opacity: op,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.4,
      transparent: op < 1,
      opacity: op,
    });

    const cy = (AC_SPEC.yStart + AC_SPEC.yEnd) / 2;
    const cz = (AC_SPEC.zBottom + AC_SPEC.zTop) / 2;
    const cx = AC_SPEC.depth / 2;

    // Indoor unit main body on A2 left solid wall
    this._addBox(g, AC_SPEC.depth, AC_SPEC.width, AC_SPEC.height, cx, cy, cz, acMat, 0x0284c7);
    // Airflow louver strip
    this._addBox(g, 0.02, AC_SPEC.width - 0.08, 0.05, AC_SPEC.depth + 0.005, cy, AC_SPEC.zBottom + 0.055, accentMat);

    // Airflow direction indicator lines
    if (isPrimary) {
      const flowMat = new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.7 });
      [-0.25, 0, 0.25].forEach((dy) => {
        const pts = [
          toWorld(AC_SPEC.depth + 0.04, cy + dy, AC_SPEC.zBottom + 0.05),
          toWorld(AC_SPEC.depth + 1.35, cy + dy, AC_SPEC.zBottom - 0.35),
        ];
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), flowMat));
      });
      this._addLabel('冷氣室內機 (92×30×24cm)', 0.45, cy, AC_SPEC.zTop + 0.14, 'rgba(2, 132, 199, 0.95)');
    }
  }

  _buildWallAcousticRef() {
    const g = this.layers.wallAcousticRef;
    const isPrimary = this.mode === 'wall-acoustic';
    const op = isPrimary ? 0.96 : 0.30;
    const { standardGap, customGap, thickness, standardPanels, customPanels } = WALL_ACOUSTIC_SPEC;

    const stdMat = new THREE.MeshStandardMaterial({
      color: isPrimary ? '#7d8590' : '#94a3b8',
      roughness: 0.9,
      transparent: op < 1,
      opacity: op,
      depthWrite: op > 0.8,
    });

    // 10 standard wall panels (60 x 120 x 5 cm, 7.5 cm air gap)
    standardPanels.forEach((p) => {
      let sx, sy, cx, cy;
      if (p.wall === 'B1') {
        sx = p.w; sy = thickness; cx = p.x; cy = standardGap + thickness / 2;
      } else if (p.wall === 'B2') {
        sx = p.w; sy = thickness; cx = p.x; cy = STUDIO.W - standardGap - thickness / 2;
      } else if (p.wall === 'A1') {
        sx = thickness; sy = p.w; cx = STUDIO.L - standardGap - thickness / 2; cy = p.y;
      } else {
        sx = thickness; sy = p.w; cx = standardGap + thickness / 2; cy = p.y;
      }
      this._addBox(g, sx, sy, p.h, cx, cy, p.z, stdMat.clone(), isPrimary ? 0x334155 : 0x64748b, p.wall);
    });

    // 7 custom door/window cover panels (5 cm thick, 2 cm offset)
    customPanels.forEach((c) => {
      const w = c.yEnd - c.yStart;
      const h = c.zEnd - c.zStart;
      const cy = (c.yStart + c.yEnd) / 2;
      const cz = (c.zStart + c.zEnd) / 2;
      const cx = c.wall === 'A1' ? STUDIO.L - customGap - thickness / 2 : customGap + thickness / 2;
      const mat = new THREE.MeshStandardMaterial({
        color: isPrimary ? c.color : '#94a3b8',
        roughness: 0.9,
        transparent: op < 1,
        opacity: op,
        depthWrite: op > 0.8,
      });
      this._addBox(g, thickness, w, h, cx, cy, cz, mat, isPrimary ? 0x1e293b : 0x64748b, c.wall);
    });

    if (isPrimary) {
      this._addLabel('B1 常規板 × 4 (60×120×5cm)', 2.95, 0.25, 2.22, 'rgba(71, 85, 105, 0.92)');
      this._addLabel('B2 常規板 × 4 (60×120×5cm)', 2.95, STUDIO.W - 0.25, 2.22, 'rgba(71, 85, 105, 0.92)');
      this._addLabel('A1 封門 (88.5×123.8cm × 2)', STUDIO.L - 0.20, 3.16, 1.85, 'rgba(91, 138, 114, 0.94)');
      this._addLabel('A1 封窗 (110.5 + 91.5 × 144.1cm)', STUDIO.L - 0.20, 1.70, 1.85, 'rgba(74, 144, 158, 0.94)');
      this._addLabel('A2 封窗 (75×160cm × 2)', 0.20, 1.95, 1.85, 'rgba(184, 125, 86, 0.94)');
      this._addLabel('A2 氣窗 (80.6×49.5cm)', 0.20, 3.10, 2.32, 'rgba(139, 114, 153, 0.94)');
      this._addLabel('A2 左常規 (z=80~200cm)', 0.20, 0.60, 1.40, 'rgba(71, 85, 105, 0.92)');
    }
  }

  _addLabel(text, x, y, z, bg, fg = '#ffffff', size = 24) {
    const s = makeTextSprite(text, bg, fg, size);
    s.position.copy(toWorld(x, y, z));
    this.layers.labels.add(s);
    return s;
  }

  setLayerVisible(name, visible) {
    if (this.layers[name]) {
      this.layers[name].visible = visible;
    }
  }

  setAutoHideWall(enabled) {
    this.autoHideWall = enabled;
  }

  setShowLabels(visible) {
    this.showLabels = visible;
    this.layers.labels.visible = visible;
  }

  setCameraPreset(preset) {
    const target = new THREE.Vector3(0, 1.35, 0);
    if (preset === 'iso') {
      this.camera.position.set(-4.6, 4.1, 4.8);
    } else if (preset === 'ceiling') {
      this.camera.position.set(-2.2, 0.65, 0.2);
      target.set(0.8, 2.55, 0);
    } else if (preset === 'top') {
      this.camera.position.set(0.01, 8.6, 0.01);
      target.set(0, 0.5, 0);
    } else if (preset === 'a2') {
      // Looking directly at A2 entrance wall
      this.camera.position.set(2.2, 1.65, 0.0);
      target.set(-2.95, 1.55, 0.0);
    } else if (preset === 'a1') {
      // Looking directly at A1 rear wall & beam
      this.camera.position.set(-1.6, 1.75, 0.0);
      target.set(2.95, 1.95, 0.0);
    } else if (preset === 'b1') {
      this.camera.position.set(0.0, 1.55, 4.8);
      target.set(0.0, 1.35, -1.8);
    } else if (preset === 'b2') {
      this.camera.position.set(0.0, 1.55, -4.8);
      target.set(0.0, 1.35, 1.8);
    }
    this.controls.target.copy(target);
    this.controls.update();
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _updateWallVisibility() {
    const p = this.camera.position;
    const isTop = p.y > STUDIO.H + 1.2;
    const hideA1 = this.autoHideWall && p.x > STUDIO.L / 2 - 0.1;
    const hideA2 = this.autoHideWall && p.x < -STUDIO.L / 2 + 0.1;
    const hideB1 = this.autoHideWall && p.z < -STUDIO.W / 2 + 0.1;
    const hideB2 = this.autoHideWall && p.z > STUDIO.W / 2 - 0.1;
    const hideCeil = this.autoHideWall && p.y > STUDIO.H + 0.15;

    this.wallTagged.forEach(({ mesh, wallKey, baseOpacity }) => {
      let hide = false;
      if (wallKey === 'A1') hide = hideA1;
      else if (wallKey === 'A2') hide = hideA2;
      else if (wallKey === 'B1') hide = hideB1;
      else if (wallKey === 'B2') hide = hideB2;
      else if (wallKey === 'CEIL') hide = hideCeil || isTop;

      const targetOp = hide ? (wallKey === 'CEIL' ? 0.06 : 0.09) : baseOpacity;
      mesh.material.opacity = targetOp;
      mesh.material.depthWrite = targetOp > 0.5;
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    this.controls.update();
    this._updateWallVisibility();
    this.renderer.render(this.scene, this.camera);
  }
}

/* ============================================================================
 * 2D Orthographic Engineering Blueprint SVG Generators (all dimensions in cm)
 * ============================================================================ */

function dimLine(x1, y1, x2, y2, text, offset = -14, color = '#334155') {
  const isHoriz = Math.abs(y2 - y1) < 0.5;
  if (isHoriz) {
    const y = y1 + offset;
    const mx = (x1 + x2) / 2;
    return `
      <g stroke="${color}" stroke-width="1" fill="none">
        <line x1="${x1}" y1="${y1}" x2="${x1}" y2="${y}" stroke-dasharray="2,2" opacity="0.5"/>
        <line x1="${x2}" y1="${y2}" x2="${x2}" y2="${y}" stroke-dasharray="2,2" opacity="0.5"/>
        <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>
        <line x1="${x1}" y1="${y - 3}" x2="${x1}" y2="${y + 3}"/>
        <line x1="${x2}" y1="${y - 3}" x2="${x2}" y2="${y + 3}"/>
      </g>
      <text x="${mx}" y="${y - 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${color}">${text}</text>
    `;
  }
  const x = x1 + offset;
  const my = (y1 + y2) / 2;
  return `
    <g stroke="${color}" stroke-width="1" fill="none">
      <line x1="${x1}" y1="${y1}" x2="${x}" y2="${y1}" stroke-dasharray="2,2" opacity="0.5"/>
      <line x1="${x2}" y1="${y2}" x2="${x}" y2="${y2}" stroke-dasharray="2,2" opacity="0.5"/>
      <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/>
      <line x1="${x - 3}" y1="${y1}" x2="${x + 3}" y2="${y1}"/>
      <line x1="${x - 3}" y1="${y2}" x2="${x + 3}" y2="${y2}"/>
    </g>
    <text x="${x + (offset < 0 ? -5 : 5)}" y="${my + 3}" text-anchor="${offset < 0 ? 'end' : 'start'}" font-size="10.5" font-weight="600" fill="${color}">${text}</text>
  `;
}

export function renderBlueprints(mode, container) {
  container.innerHTML = '';
  if (mode === 'paint') {
    container.innerHTML = buildPaintBlueprints();
  } else if (mode === 'electrical') {
    container.innerHTML = buildElectricalBlueprints();
  } else if (mode === 'ceiling-acoustic') {
    container.innerHTML = buildCeilingAcousticBlueprints();
  } else if (mode === 'wall-acoustic') {
    container.innerHTML = buildWallAcousticBlueprints();
  } else if (mode === 'floor') {
    container.innerHTML = buildFloorBlueprints();
  } else if (mode === 'ac') {
    container.innerHTML = buildACBlueprints();
  }
}

function cardWrap(title, subtitle, svgContent) {
  return `
    <div class="blueprint-card">
      <div class="blueprint-card-header">
        <h3>${title}</h3>
        <span>${subtitle}</span>
      </div>
      <div class="blueprint-svg-wrap">${svgContent}</div>
    </div>
  `;
}

// 1. PAINT 2D Blueprints
function buildPaintBlueprints() {
  const s = 100; // 1m = 100px
  const ox = 70;
  const oy = 52;
  const W = STUDIO.L * s;
  const H = STUDIO.W * s;

  const ceilSvg = `
    <svg viewBox="0 0 730 465" xmlns="http://www.w3.org/2000/svg">
      <rect x="${ox}" y="${oy}" width="${W}" height="${H}" fill="#7896A3" fill-opacity="0.32" stroke="#18202c" stroke-width="2"/>
      <!-- Beam A2 -->
      <rect x="${ox}" y="${oy}" width="${0.15 * s}" height="${H}" fill="#7896A3" fill-opacity="0.72" stroke="#1e293b" stroke-width="1.2"/>
      <!-- Beam A1 -->
      <rect x="${ox + 4.615 * s}" y="${oy}" width="${0.265 * s}" height="${H}" fill="#7896A3" fill-opacity="0.72" stroke="#1e293b" stroke-width="1.2"/>
      <text x="${ox + 2.30 * s}" y="${oy + 1.80 * s}" text-anchor="middle" font-size="13" font-weight="700" fill="#1e3a4c">主天花板：莫蘭迪藍 N206-6</text>
      <text x="${ox + 2.30 * s}" y="${oy + 2.02 * s}" text-anchor="middle" font-size="11" fill="#334155">淨高 290 cm（含兩根橫梁全面同色）</text>
      <text x="${ox + 4.747 * s}" y="${oy + 1.80 * s}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff" transform="rotate(-90 ${ox + 4.747 * s} ${oy + 1.80 * s})">橫梁 26.5×34.5cm</text>
      <text x="${ox + 5.39 * s}" y="${oy + 1.80 * s}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#1e3a4c">梁後凹槽</text>
      <text x="${ox + 5.39 * s}" y="${oy + 1.98 * s}" text-anchor="middle" font-size="10" fill="#334155">102 cm</text>
      ${dimLine(ox, oy, ox + W, oy, '全室總長 590 cm', -22)}
      ${dimLine(ox, oy, ox, oy + H, '360 cm', -18)}
      ${dimLine(ox + 4.88 * s, oy + H, ox + W, oy + H, '102 cm', 20)}
      ${dimLine(ox + 4.615 * s, oy + H, ox + 4.88 * s, oy + H, '26.5', 36)}
      <text x="${ox - 8}" y="${oy + H + 34}" font-size="10.5" fill="#475569">A2 入口側</text>
      <text x="${ox + W - 46}" y="${oy + H + 34}" font-size="10.5" fill="#475569">A1 後牆側</text>
    </svg>
  `;

  // Elevation for A1 and A2 showing no-paint wood zones
  const es = 78;
  const elevSvg = `
    <svg viewBox="0 0 730 300" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="noPaint" width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="#e5d0b5"/>
          <line x1="0" y1="0" x2="0" y2="10" stroke="#9a3412" stroke-width="2" opacity="0.5"/>
        </pattern>
      </defs>
      <!-- A2 Entrance Wall (left) -->
      <g transform="translate(45, 36)">
        <text x="${1.8 * es}" y="-14" text-anchor="middle" font-size="12" font-weight="700" fill="#18202c">A2 入口短牆立面（寬 360 × 高 290 cm）</text>
        <rect x="0" y="0" width="${3.6 * es}" height="${2.9 * es}" fill="#F3EEE1" stroke="#18202c" stroke-width="1.8"/>
        <!-- Top beam A2 -->
        <rect x="0" y="0" width="${3.6 * es}" height="${0.345 * es}" fill="#7896A3" fill-opacity="0.72" stroke="#1e293b"/>
        <text x="${1.8 * es}" y="${0.21 * es}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">凸梁深 34.5 cm（莫蘭迪藍）</text>
        <!-- Sealed window -->
        <rect x="${1.2 * es}" y="${0.345 * es}" width="${1.5 * es}" height="${1.6 * es}" fill="url(#noPaint)" stroke="#9a3412"/>
        <text x="${1.95 * es}" y="${1.15 * es}" text-anchor="middle" font-size="10" font-weight="700" fill="#7c2d12">封窗不上漆</text>
        <text x="${1.95 * es}" y="${1.32 * es}" text-anchor="middle" font-size="9.5" fill="#7c2d12">150×160 cm</text>
        <!-- Transom -->
        <rect x="${2.7 * es}" y="${0.34 * es}" width="${0.806 * es}" height="${0.495 * es}" fill="url(#noPaint)" stroke="#9a3412"/>
        <text x="${3.1 * es}" y="${0.62 * es}" text-anchor="middle" font-size="9" font-weight="700" fill="#7c2d12">氣窗不上漆</text>
        <!-- Entrance door -->
        <rect x="${2.7 * es}" y="${0.835 * es}" width="${0.9 * es}" height="${2.065 * es}" fill="#cbd5e1" stroke="#334155"/>
        <text x="${3.15 * es}" y="${1.9 * es}" text-anchor="middle" font-size="10" font-weight="600" fill="#334155">入口鋁門</text>
        <text x="${0.6 * es}" y="${1.5 * es}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">百合白實牆</text>
        <text x="${0.6 * es}" y="${1.68 * es}" text-anchor="middle" font-size="9.5" fill="#475569">寬 120 cm</text>
        <text x="${1.95 * es}" y="${2.45 * es}" text-anchor="middle" font-size="9.5" fill="#334155">窗下實牆高 95.5 cm（百合白）</text>
      </g>

      <!-- A1 Rear Wall (right) -->
      <g transform="translate(395, 36)">
        <text x="${1.8 * es}" y="-14" text-anchor="middle" font-size="12" font-weight="700" fill="#18202c">A1 後封閉短牆立面（寬 360 × 高 290 cm）</text>
        <rect x="0" y="0" width="${3.6 * es}" height="${2.9 * es}" fill="#F3EEE1" stroke="#18202c" stroke-width="1.8"/>
        <!-- Sealed window -->
        <rect x="${0.695 * es}" y="0" width="${2.02 * es}" height="${1.865 * es}" fill="url(#noPaint)" stroke="#9a3412"/>
        <text x="${1.705 * es}" y="${0.92 * es}" text-anchor="middle" font-size="10" font-weight="700" fill="#7c2d12">雙封窗不上漆</text>
        <text x="${1.705 * es}" y="${1.10 * es}" text-anchor="middle" font-size="9.5" fill="#7c2d12">202×186.5 cm</text>
        <!-- Sealed door -->
        <rect x="${2.715 * es}" y="0" width="${0.885 * es}" height="${2.44 * es}" fill="url(#noPaint)" stroke="#9a3412"/>
        <text x="${3.15 * es}" y="${1.2 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#7c2d12">封門不上漆</text>
        <rect x="${2.715 * es}" y="${2.44 * es}" width="${0.885 * es}" height="${0.46 * es}" fill="#cbd5e1" stroke="#334155"/>
        <text x="${3.15 * es}" y="${2.71 * es}" text-anchor="middle" font-size="8.5" fill="#334155">鋁門底</text>
        <text x="${0.35 * es}" y="${1.5 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">實牆</text>
        <text x="${0.35 * es}" y="${1.66 * es}" text-anchor="middle" font-size="9" fill="#475569">69.5</text>
        <text x="${1.705 * es}" y="${2.42 * es}" text-anchor="middle" font-size="9.5" fill="#334155">窗下實牆高 103.5 cm（百合白）</text>
      </g>
    </svg>
  `;

  return (
    cardWrap('2D 天花板與橫梁塗刷俯視圖', '莫蘭迪藍 N206-6（約 26.8 m²）', ceilSvg) +
    cardWrap('2D A1 / A2 短牆分色立面圖（斜線區不上漆）', 'B1、B2 兩面長牆為全實牆，全面刷百合白 #4092', elevSvg)
  );
}

// 2. ELECTRICAL 2D Blueprints
function buildElectricalBlueprints() {
  const s = 100;
  const ox = 72;
  const oy = 52;
  const W = STUDIO.L * s;
  const H = STUDIO.W * s;

  const cloudRects = CEILING_ACOUSTIC_SPEC.clouds
    .map(
      (c) =>
        `<rect x="${ox + (c.cx - 0.6) * s}" y="${oy + (c.cy - 0.3) * s}" width="${1.2 * s}" height="${0.6 * s}" fill="#e2e8f0" fill-opacity="0.55" stroke="#94a3b8" stroke-dasharray="4,3"/>`
    )
    .join('');

  const trackLines = ELECTRICAL_SPEC.tracks
    .map(
      (t) =>
        `<line x1="${ox + t.x1 * s}" y1="${oy + t.y1 * s}" x2="${ox + t.x2 * s}" y2="${oy + t.y2 * s}" stroke="#d97706" stroke-width="5" stroke-linecap="round"/>`
    )
    .join('');

  const outletDots = ELECTRICAL_SPEC.outlets
    .map((o) => {
      const px = ox + o.x * s;
      const py = oy + o.y * s;
      const isAC = o.id === 'P-AC';
      const dx = o.wall === 'A2' ? 14 : 0;
      const dy = o.wall === 'B1' ? 14 : o.wall === 'B2' ? -10 : 0;
      return `
        <circle cx="${px}" cy="${py}" r="6" fill="${isAC ? '#0284c7' : '#ea580c'}" stroke="#ffffff" stroke-width="1.5"/>
        <text x="${px + dx}" y="${py + dy}" text-anchor="${o.wall === 'A2' ? 'start' : 'middle'}" font-size="10" font-weight="700" fill="${isAC ? '#0369a1' : '#c2410c'}">${o.id}</text>
      `;
    })
    .join('');

  const planSvg = `
    <svg viewBox="0 0 740 475" xmlns="http://www.w3.org/2000/svg">
      <rect x="${ox}" y="${oy}" width="${W}" height="${H}" fill="#ffffff" stroke="#18202c" stroke-width="2"/>
      <!-- Beam A1 & A2 -->
      <rect x="${ox}" y="${oy}" width="${0.15 * s}" height="${H}" fill="#cbd5e1" opacity="0.6"/>
      <rect x="${ox + 4.615 * s}" y="${oy}" width="${0.265 * s}" height="${H}" fill="#cbd5e1" stroke="#64748b"/>
      <!-- 10cm slant panel zone -->
      <rect x="${ox + 5.405 * s}" y="${oy}" width="${0.495 * s}" height="${H}" fill="#dbeafe" opacity="0.6" stroke="#93c5fd" stroke-dasharray="3,2"/>
      <!-- Reference ceiling clouds -->
      ${cloudRects}
      <!-- Tracks -->
      ${trackLines}
      <!-- Switches -->
      <rect x="${ox + 0.16 * s}" y="${oy + H - 6}" width="12" height="12" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
      <text x="${ox + 0.22 * s}" y="${oy + H - 12}" text-anchor="middle" font-size="10" font-weight="700" fill="#dc2626">SW1 三迴路開關</text>
      <!-- Outlets -->
      ${outletDots}

      <!-- Key track dimensions -->
      ${dimLine(ox, oy, ox, oy + 0.70 * s, '70 cm', -16, '#b45309')}
      ${dimLine(ox, oy + 2.90 * s, ox, oy + H, '70 cm', -16, '#b45309')}
      ${dimLine(ox + 0.45 * s, oy, ox + 4.50 * s, oy, '主雙軌長 405 cm（x = 45 ~ 450 cm）', -20, '#b45309')}
      ${dimLine(ox + 5.20 * s, oy + H, ox + W, oy + H, '短軌距 A1 70 cm', 22, '#b45309')}
      <text x="${ox + 3.28 * s}" y="${oy + 1.84 * s}" text-anchor="middle" font-size="10.5" fill="#64748b">吸音雲範圍（與主軌保持 18 cm 淨空）</text>
      <text x="${ox + 5.20 * s}" y="${oy + 0.48 * s}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#b45309">T3 230cm</text>
    </svg>
  `;

  // Wall strip diagram for B1 and B2 outlet heights and X distances from A2
  const ws = 95;
  const wx = 60;
  const wallSvg = `
    <svg viewBox="0 0 700 280" xmlns="http://www.w3.org/2000/svg">
      <!-- B1 Left Wall -->
      <g transform="translate(${wx}, 30)">
        <text x="0" y="-10" font-size="11.5" font-weight="700" fill="#18202c">B1 左長牆插座放樣（由 A2 入口牆往右量測，皆離地 35 cm）</text>
        <rect x="0" y="0" width="${5.9 * ws}" height="82" fill="#f8fafc" stroke="#18202c" stroke-width="1.5"/>
        <line x1="0" y1="68" x2="${4.6 * ws}" y2="68" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="5,3"/>
        ${[
          { id: 'P2 四孔', x: 1.40 },
          { id: 'P3 雙孔', x: 2.80 },
          { id: 'P4 四孔', x: 4.60 },
        ]
          .map(
            (p) => `
          <rect x="${p.x * ws - 7}" y="61" width="14" height="14" rx="2" fill="#ea580c"/>
          <text x="${p.x * ws}" y="52" text-anchor="middle" font-size="10" font-weight="700" fill="#c2410c">${p.id}</text>
          <text x="${p.x * ws}" y="97" text-anchor="middle" font-size="10" fill="#334155">距 A2 ${Math.round(p.x * 100)} cm</text>
        `
          )
          .join('')}
      </g>

      <!-- B2 Right Wall -->
      <g transform="translate(${wx}, 162)">
        <text x="0" y="-10" font-size="11.5" font-weight="700" fill="#18202c">B2 右長牆開關與插座放樣（由 A2 入口牆往右量測）</text>
        <rect x="0" y="0" width="${5.9 * ws}" height="82" fill="#f8fafc" stroke="#18202c" stroke-width="1.5"/>
        <line x1="${0.20 * ws}" y1="68" x2="${4.50 * ws}" y2="68" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="5,3"/>
        <line x1="${0.20 * ws}" y1="0" x2="${0.20 * ws}" y2="68" stroke="#f59e0b" stroke-width="2.5"/>
        <!-- SW1 -->
        <rect x="${0.20 * ws - 6}" y="34" width="12" height="14" rx="2" fill="#dc2626"/>
        <text x="${0.20 * ws + 10}" y="44" font-size="10" font-weight="700" fill="#dc2626">SW1 (距 A2 20cm / 離地 120cm)</text>
        ${[
          { id: 'P5 雙孔', x: 2.70 },
          { id: 'P6 雙孔', x: 4.50 },
        ]
          .map(
            (p) => `
          <rect x="${p.x * ws - 7}" y="61" width="14" height="14" rx="2" fill="#ea580c"/>
          <text x="${p.x * ws}" y="52" text-anchor="middle" font-size="10" font-weight="700" fill="#c2410c">${p.id}</text>
          <text x="${p.x * ws}" y="97" text-anchor="middle" font-size="10" fill="#334155">距 A2 ${Math.round(p.x * 100)} cm (高 35cm)</text>
        `
          )
          .join('')}
      </g>
    </svg>
  `;

  return (
    cardWrap('2D 天花板軌道燈與插座平面放樣圖', '橘色實線為軌道條，灰色虛線為天花板吸音雲避讓區', planSvg) +
    cardWrap('2D B1 / B2 長牆明管與點位展開圖', 'A2 牆尚有 P1（距 B1 60cm / 高 35cm）與 P-AC 220V（距 B1 108cm / 高 235cm）', wallSvg)
  );
}

// 3. CEILING ACOUSTIC 2D Blueprints
function buildCeilingAcousticBlueprints() {
  const s = 100;
  const ox = 72;
  const oy = 52;
  const W = STUDIO.L * s;
  const H = STUDIO.W * s;

  let cloudsSvg = '';
  CEILING_ACOUSTIC_SPEC.clouds.forEach((c) => {
    const x0 = ox + (c.cx - 0.6) * s;
    const y0 = oy + (c.cy - 0.3) * s;
    cloudsSvg += `<rect x="${x0}" y="${y0}" width="${1.2 * s}" height="${0.6 * s}" fill="#3b82f6" fill-opacity="0.22" stroke="#1d4ed8" stroke-width="1.6"/>`;
    cloudsSvg += `<text x="${ox + c.cx * s}" y="${oy + c.cy * s + 4}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e3a8a">${c.id} (120×60)</text>`;
    // 4 drill anchor points (inset 10cm X, 6cm Y)
    [
      [c.cx - 0.5, c.cy - 0.24],
      [c.cx - 0.5, c.cy + 0.24],
      [c.cx + 0.5, c.cy - 0.24],
      [c.cx + 0.5, c.cy + 0.24],
    ].forEach(([dx, dy]) => {
      cloudsSvg += `<circle cx="${ox + dx * s}" cy="${oy + dy * s}" r="3" fill="#1d4ed8"/>`;
    });
  });

  const planSvg = `
    <svg viewBox="0 0 740 475" xmlns="http://www.w3.org/2000/svg">
      <rect x="${ox}" y="${oy}" width="${W}" height="${H}" fill="#ffffff" stroke="#18202c" stroke-width="2"/>
      <!-- Reference tracks -->
      <line x1="${ox + 0.45 * s}" y1="${oy + 0.70 * s}" x2="${ox + 4.50 * s}" y2="${oy + 0.70 * s}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6,4"/>
      <line x1="${ox + 0.45 * s}" y1="${oy + 2.90 * s}" x2="${ox + 4.50 * s}" y2="${oy + 2.90 * s}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6,4"/>
      <line x1="${ox + 5.20 * s}" y1="${oy + 0.65 * s}" x2="${ox + 5.20 * s}" y2="${oy + 2.95 * s}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6,4"/>
      <!-- Beam wrap -->
      <rect x="${ox + 4.565 * s}" y="${oy}" width="${0.365 * s}" height="${H}" fill="#0ea5e9" fill-opacity="0.3" stroke="#0284c7" stroke-width="1.5"/>
      <text x="${ox + 4.747 * s}" y="${oy + 1.8 * s}" text-anchor="middle" font-size="10" font-weight="700" fill="#0369a1" transform="rotate(-90 ${ox + 4.747 * s} ${oy + 1.8 * s})">橫梁三面 5cm 包覆</text>
      <!-- A1 45 deg slant 10cm -->
      <rect x="${ox + 5.405 * s}" y="${oy}" width="${0.495 * s}" height="${H}" fill="#1d4ed8" fill-opacity="0.24" stroke="#1e40af" stroke-width="1.5"/>
      <text x="${ox + 5.65 * s}" y="${oy + 1.8 * s}" text-anchor="middle" font-size="10" font-weight="700" fill="#1e3a8a" transform="rotate(-90 ${ox + 5.65 * s} ${oy + 1.8 * s})">45° 斜掛 × 3 (10cm)</text>
      <!-- 6 clouds + 24 holes -->
      ${cloudsSvg}
      <!-- Dimensions -->
      ${dimLine(ox, oy, ox + 2.05 * s, oy, '距 A2 205 cm', -18, '#1d4ed8')}
      ${dimLine(ox + 2.05 * s, oy, ox + 4.50 * s, oy, '吸音雲總長 245 cm', -18, '#1d4ed8')}
      ${dimLine(ox, oy, ox, oy + 0.88 * s, '88 cm', -16, '#1d4ed8')}
      ${dimLine(ox, oy + 0.88 * s, ox, oy + 2.72 * s, '184 cm', -16, '#1d4ed8')}
      ${dimLine(ox + 4.93 * s, oy + H, ox + 5.405 * s, oy + H, '淨空 47.5 cm', 22, '#0369a1')}
    </svg>
  `;

  // X-Z side section around rear beam + 10cm 45 deg slant corner
  const secSvg = `
    <svg viewBox="0 0 720 265" xmlns="http://www.w3.org/2000/svg">
      <!-- Scale: x from 3.80m to 5.90m (2.10m -> 525px => 250px/m), z from 2.00m to 2.90m (0.90m -> 225px) -->
      <g transform="translate(80, 22)">
        <!-- Ceiling line z=2.90 -->
        <line x1="0" y1="0" x2="525" y2="0" stroke="#18202c" stroke-width="2.5"/>
        <!-- A1 Wall x=5.90 -->
        <line x1="525" y1="0" x2="525" y2="210" stroke="#18202c" stroke-width="2.5"/>
        <!-- Cloud edge (x=3.80..4.50, z=2.67..2.72) -->
        <rect x="0" y="45" width="175" height="12.5" fill="#3b82f6" fill-opacity="0.35" stroke="#1d4ed8" stroke-width="1.5"/>
        <line x1="150" y1="0" x2="150" y2="45" stroke="#334155" stroke-width="1.5"/>
        <text x="72" y="34" font-size="10" font-weight="700" fill="#1e3a8a">吸音雲 (垂降 18 cm)</text>
        <!-- Concrete Beam (x=4.615..4.880 -> 203.75..270, z=2.555..2.90 -> 0..86.25) -->
        <rect x="203.75" y="0" width="66.25" height="86.25" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
        <text x="237" y="46" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">水泥橫梁</text>
        <!-- 5cm U-wrap -->
        <path d="M 191.25 0 L 203.75 0 L 203.75 86.25 L 270 86.25 L 270 0 L 282.5 0 L 282.5 98.75 L 191.25 98.75 Z" fill="#0ea5e9" fill-opacity="0.4" stroke="#0284c7" stroke-width="1.5"/>
        <text x="237" y="114" text-anchor="middle" font-size="10" font-weight="700" fill="#0369a1">三面 5cm 包覆 (底高 250.5 cm)</text>
        <!-- Rear track at x=5.20 (350px) -->
        <rect x="344" y="0" width="12" height="10" fill="#d97706"/>
        <text x="350" y="26" text-anchor="middle" font-size="9.5" font-weight="700" fill="#b45309">x=520cm 短軌</text>
        <!-- 45 deg 10cm slant panel in corner (x=5.90, z=2.90) -->
        <!-- Back edge: (5.476, 2.90) -> (419, 0) to (5.90, 2.476) -> (525, 106) -->
        <!-- Front edge: (5.405, 2.90) -> (401.25, 0) to (5.90, 2.405) -> (525, 123.75) -->
        <polygon points="419,0 525,106 507.3,123.7 401.3,17.7" fill="#2563eb" fill-opacity="0.38" stroke="#1e40af" stroke-width="1.6"/>
        <text x="455" y="148" text-anchor="middle" font-size="10" font-weight="700" fill="#1e3a8a">45° 斜掛 (厚 10 cm)</text>
        <text x="455" y="163" text-anchor="middle" font-size="9.5" fill="#334155">前緣距 A1 49.5 cm</text>
        <!-- Clearance dim between beam wrap (282.5) and slant front (401.25) -->
        ${dimLine(282.5, 180, 401.25, 180, '淨空 47.5 cm', 0, '#0369a1')}
        <text x="533" y="105" font-size="10" font-weight="700" fill="#18202c">A1</text>
      </g>
    </svg>
  `;

  return (
    cardWrap('2D 天花板 6 片吸音雲與橫梁平面座標圖', '藍點為吸音雲四角懸吊參考位置，橘色虛線為軌道燈位置', planSvg) +
    cardWrap('2D 後區 X-Z 縱向側剖面尺寸圖（橫梁 5 cm 包覆 ＋ 10 cm 45° 斜掛）', '標示 x = 520 cm 短軌與 47.5 cm 淨空帶尺寸', secSvg)
  );
}

// 4. FLOOR 2D Blueprints
function buildFloorBlueprints() {
  const s = 100;
  const ox = 72;
  const oy = 52;
  const W = STUDIO.L * s;
  const H = STUDIO.W * s;

  let plankLines = '';
  for (let y = 0.2; y < STUDIO.W; y += 0.2) {
    plankLines += `<line x1="${ox}" y1="${oy + y * s}" x2="${ox + W}" y2="${oy + y * s}" stroke="#7c4a2d" stroke-opacity="0.22" stroke-width="1"/>`;
  }

  const svg = `
    <svg viewBox="0 0 740 475" xmlns="http://www.w3.org/2000/svg">
      <rect x="${ox}" y="${oy}" width="${W}" height="${H}" fill="#5A3E2B" fill-opacity="0.18" stroke="#18202c" stroke-width="2"/>
      ${plankLines}
      <!-- Direction arrows -->
      <line x1="${ox + 1.2 * s}" y1="${oy + 1.8 * s}" x2="${ox + 4.7 * s}" y2="${oy + 1.8 * s}" stroke="#5A3E2B" stroke-width="3"/>
      <polygon points="${ox + 4.7 * s},${oy + 1.8 * s} ${ox + 4.55 * s},${oy + 1.72 * s} ${ox + 4.55 * s},${oy + 1.88 * s}" fill="#5A3E2B"/>
      <polygon points="${ox + 1.2 * s},${oy + 1.8 * s} ${ox + 1.35 * s},${oy + 1.72 * s} ${ox + 1.35 * s},${oy + 1.88 * s}" fill="#5A3E2B"/>
      <text x="${ox + 2.95 * s}" y="${oy + 1.62 * s}" text-anchor="middle" font-size="13" font-weight="700" fill="#4e3524">長向鋪設方向（590 cm）</text>
      <text x="${ox + 2.95 * s}" y="${oy + 2.08 * s}" text-anchor="middle" font-size="11.5" fill="#475569">淨面積 21.24 m²（6.42 坪）</text>

      <!-- A2 Entrance door threshold -->
      <line x1="${ox}" y1="${oy + 2.70 * s}" x2="${ox}" y2="${oy + H}" stroke="#dc2626" stroke-width="5"/>
      <text x="${ox + 12}" y="${oy + 3.18 * s}" font-size="10.5" font-weight="700" fill="#b91c1c">A2 外開鋁門洞 (90.0 cm)</text>

      <!-- A1 Sealed door bottom edge -->
      <line x1="${ox + W}" y1="${oy + 2.715 * s}" x2="${ox + W}" y2="${oy + H}" stroke="#0284c7" stroke-width="5"/>
      <text x="${ox + W - 12}" y="${oy + 3.18 * s}" text-anchor="end" font-size="10.5" font-weight="700" fill="#0369a1">A1 原鋁門底緣 (88.5 cm)</text>

      ${dimLine(ox, oy, ox + W, oy, '淨長 590 cm', -20)}
      ${dimLine(ox, oy, ox, oy + H, '淨寬 360 cm', -18)}
    </svg>
  `;
  return cardWrap('2D 地板淨尺寸與鋪設方向圖', '空間淨尺寸 590 × 360 cm，無隔間；牆邊收邊待定', svg);
}

// 5. AC 2D Blueprints
function buildACBlueprints() {
  // Elevation of A2 wall showing AC unit + beamA2 + clearance + future A2 acoustic panel + P-AC 220V
  const s = 135; // 1m = 135px
  const ox = 85;
  const oy = 38;
  const W = 3.60 * s;
  const H = 2.90 * s;

  const acX = ox + AC_SPEC.yStart * s;
  const acY = oy + (2.90 - AC_SPEC.zTop) * s;
  const acW = AC_SPEC.width * s;
  const acH = AC_SPEC.height * s;

  const elevSvg = `
    <svg viewBox="0 0 660 470" xmlns="http://www.w3.org/2000/svg">
      <!-- Wall outline -->
      <rect x="${ox}" y="${oy}" width="${W}" height="${H}" fill="#f8fafc" stroke="#18202c" stroke-width="2"/>
      <!-- Beam A2 (depth 34.5cm) -->
      <rect x="${ox}" y="${oy}" width="${W}" height="${0.345 * s}" fill="#cbd5e1" stroke="#475569"/>
      <text x="${ox + W / 2}" y="${oy + 0.21 * s}" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">A2 牆頂凸梁（突出 15 cm，梁底離地 255.5 cm）</text>
      <!-- Sealed window (y=1.20..2.70) -->
      <rect x="${ox + 1.20 * s}" y="${oy + 0.345 * s}" width="${1.50 * s}" height="${1.60 * s}" fill="#f1e4d1" stroke="#b45309" stroke-dasharray="4,3"/>
      <text x="${ox + 1.95 * s}" y="${oy + 1.15 * s}" text-anchor="middle" font-size="11" fill="#92400e">木板封窗 (150×160 cm)</text>
      <!-- Transom + Door -->
      <rect x="${ox + 2.70 * s}" y="${oy + 0.34 * s}" width="${0.806 * s}" height="${0.495 * s}" fill="#f1e4d1" stroke="#b45309" stroke-dasharray="4,3"/>
      <rect x="${ox + 2.70 * s}" y="${oy + 0.835 * s}" width="${0.90 * s}" height="${2.065 * s}" fill="#e2e8f0" stroke="#475569"/>
      <text x="${ox + 3.15 * s}" y="${oy + 1.9 * s}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">入口鋁門</text>

      <!-- Future A2 left acoustic panel (y=0.30..0.90, z=0.80..2.00) -->
      <rect x="${ox + 0.30 * s}" y="${oy + 0.90 * s}" width="${0.60 * s}" height="${1.20 * s}" fill="#cbd5e1" fill-opacity="0.45" stroke="#64748b" stroke-dasharray="4,3"/>
      <text x="${ox + 0.60 * s}" y="${oy + 1.50 * s}" text-anchor="middle" font-size="10" fill="#475569">未來吸音板</text>
      <text x="${ox + 0.60 * s}" y="${oy + 1.65 * s}" text-anchor="middle" font-size="9.5" fill="#64748b">(離地 80~200cm)</text>

      <!-- AC Indoor Unit -->
      <rect x="${acX}" y="${acY}" width="${acW}" height="${acH}" rx="4" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.2"/>
      <text x="${acX + acW / 2}" y="${acY + acH / 2 - 2}" text-anchor="middle" font-size="11" font-weight="700" fill="#0369a1">冷氣室內機</text>
      <text x="${acX + acW / 2}" y="${acY + acH / 2 + 12}" text-anchor="middle" font-size="9.5" fill="#0369a1">約 92 × 30 cm</text>

      <!-- P-AC 220V power -->
      <circle cx="${ox + 1.08 * s}" cy="${oy + (2.90 - 2.35) * s}" r="6" fill="#0284c7" stroke="#ffffff" stroke-width="1.5"/>
      <text x="${ox + 1.15 * s}" y="${oy + (2.90 - 2.35) * s + 4}" font-size="9.5" font-weight="700" fill="#0369a1">220V</text>

      <!-- Key dims -->
      ${dimLine(ox, oy + H, ox + 1.20 * s, oy + H, '左實牆 120 cm', 20, '#18202c')}
      ${dimLine(ox, acY, ox, oy + 0.345 * s, '迴風 15.5cm', -14, '#0284c7')}
      ${dimLine(ox, acY + acH, ox, oy + H, '機底離地 210 cm', -14, '#0284c7')}
      ${dimLine(ox, oy + 0.90 * s, ox, acY + acH, '淨空 10cm', -14, '#64748b')}
    </svg>
  `;

  // Top-down airflow & clearance plan
  const ps = 95;
  const px = 70;
  const py = 44;
  const planSvg = `
    <svg viewBox="0 0 700 420" xmlns="http://www.w3.org/2000/svg">
      <rect x="${px}" y="${py}" width="${5.9 * ps}" height="${3.6 * ps}" fill="#ffffff" stroke="#18202c" stroke-width="2"/>
      <!-- Reference tracks & clouds -->
      <line x1="${px + 0.45 * ps}" y1="${py + 0.70 * ps}" x2="${px + 4.50 * ps}" y2="${py + 0.70 * ps}" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="5,4"/>
      <line x1="${px + 0.45 * ps}" y1="${py + 2.90 * ps}" x2="${px + 4.50 * ps}" y2="${py + 2.90 * ps}" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="5,4"/>
      <rect x="${px + 2.05 * ps}" y="${py + 0.88 * ps}" width="${2.45 * ps}" height="${1.84 * ps}" fill="#e2e8f0" fill-opacity="0.5" stroke="#94a3b8" stroke-dasharray="4,3"/>
      <rect x="${px + 4.615 * ps}" y="${py}" width="${0.265 * ps}" height="${3.6 * ps}" fill="#cbd5e1"/>
      <!-- AC Unit -->
      <rect x="${px}" y="${py + AC_SPEC.yStart * ps}" width="${AC_SPEC.depth * ps}" height="${AC_SPEC.width * ps}" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/>
      <!-- Airflow fan -->
      <polygon points="${px + 0.24 * ps},${py + 0.25 * ps} ${px + 2.2 * ps},${py + 0.12 * ps} ${px + 2.2 * ps},${py + 1.35 * ps} ${px + 0.24 * ps},${py + 0.95 * ps}" fill="#38bdf8" fill-opacity="0.16"/>
      <text x="${px + 1.15 * ps}" y="${py + 0.65 * ps}" text-anchor="middle" font-size="11" font-weight="700" fill="#0369a1">冷氣出風方向（避開吸音雲與軌道）</text>
      <text x="${px + 3.28 * ps}" y="${py + 1.85 * ps}" text-anchor="middle" font-size="10.5" fill="#64748b">吸音雲 (垂降 18 cm)</text>
      <text x="${px - 10}" y="${py + 0.60 * ps}" text-anchor="end" font-size="10" font-weight="700" fill="#0284c7">A2 室內機</text>
      <text x="${px + 0.1 * ps}" y="${py + 3.6 * ps + 20}" font-size="10.5" fill="#475569">室外機位置與管線路徑：待現場評估確認</text>
    </svg>
  `;

  return (
    cardWrap('2D A2 入口牆正立面定位圖', '左側實心水泥牆寬 120 cm，標示梁底、機身與周邊淨距', elevSvg) +
    cardWrap('2D 俯視位置與周邊物件距離圖', '橘色虛線為主軌道（y = 70 / 290 cm）、灰色虛線為天花板吸音雲', planSvg)
  );
}

// 6. WALL ACOUSTIC 2D Blueprints (4 wall elevations)
function buildWallAcousticBlueprints() {
  const es = 78; // 1m = 78px for A2 / A1 short walls
  const shortSvg = `
    <svg viewBox="0 0 740 315" xmlns="http://www.w3.org/2000/svg">
      <!-- A2 Entrance Wall (left) -->
      <g transform="translate(46, 38)">
        <text x="${1.8 * es}" y="-14" text-anchor="middle" font-size="12" font-weight="700" fill="#18202c">A2 入口短牆立面（360 × 290 cm）</text>
        <rect x="0" y="0" width="${3.6 * es}" height="${2.9 * es}" fill="#f8fafc" stroke="#18202c" stroke-width="1.8"/>
        <!-- Beam A2 -->
        <rect x="0" y="0" width="${3.6 * es}" height="${0.345 * es}" fill="#cbd5e1" stroke="#475569"/>
        <!-- Door -->
        <rect x="${2.7 * es}" y="${0.835 * es}" width="${0.9 * es}" height="${2.065 * es}" fill="#e2e8f0" stroke="#64748b"/>
        <text x="${3.15 * es}" y="${1.9 * es}" text-anchor="middle" font-size="10" fill="#475569">入口鋁門</text>
        <!-- AC reference -->
        <rect x="${0.14 * es}" y="${0.50 * es}" width="${0.92 * es}" height="${0.30 * es}" fill="#e0f2fe" stroke="#0284c7" stroke-dasharray="4,2"/>
        <text x="${0.60 * es}" y="${0.69 * es}" text-anchor="middle" font-size="9" font-weight="700" fill="#0369a1">冷氣 (210~240)</text>
        <!-- A2 Left standard panel (60x120, y=30..90, z=80..200) -->
        <rect x="${0.30 * es}" y="${0.90 * es}" width="${0.60 * es}" height="${1.20 * es}" fill="#7d8590" fill-opacity="0.32" stroke="#334155" stroke-width="1.5"/>
        <text x="${0.60 * es}" y="${1.46 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e293b">60×120</text>
        <text x="${0.60 * es}" y="${1.64 * es}" text-anchor="middle" font-size="8.5" fill="#475569">z=80~200</text>
        <!-- A2 Custom window x2 (75x160 each) -->
        <rect x="${1.20 * es}" y="${0.345 * es}" width="${0.75 * es}" height="${1.60 * es}" fill="#b87d56" fill-opacity="0.32" stroke="#9a3412" stroke-width="1.5"/>
        <rect x="${1.95 * es}" y="${0.345 * es}" width="${0.75 * es}" height="${1.60 * es}" fill="#b87d56" fill-opacity="0.32" stroke="#9a3412" stroke-width="1.5"/>
        <text x="${1.575 * es}" y="${1.12 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#7c2d12">75×160</text>
        <text x="${2.325 * es}" y="${1.12 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#7c2d12">75×160</text>
        <!-- A2 Custom transom (80.6x49.5) -->
        <rect x="${2.70 * es}" y="${0.34 * es}" width="${0.806 * es}" height="${0.495 * es}" fill="#8b7299" fill-opacity="0.36" stroke="#581c87" stroke-width="1.5"/>
        <text x="${3.10 * es}" y="${0.62 * es}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#4c1d95">80.6×49.5</text>
        <text x="${1.80 * es}" y="${2.9 * es + 18}" text-anchor="middle" font-size="9.5" fill="#475569">A2 左常規板距冷氣機底 10 cm；封窗板 z = 95.5 ~ 255.5 cm</text>
      </g>

      <!-- A1 Rear Wall (right) -->
      <g transform="translate(402, 38)">
        <text x="${1.8 * es}" y="-14" text-anchor="middle" font-size="12" font-weight="700" fill="#18202c">A1 後封閉短牆立面（360 × 290 cm）</text>
        <rect x="0" y="0" width="${3.6 * es}" height="${2.9 * es}" fill="#f8fafc" stroke="#18202c" stroke-width="1.8"/>
        <!-- Top 45-deg slant corner shadow zone (z=247.6..290) -->
        <rect x="0" y="0" width="${3.6 * es}" height="${0.424 * es}" fill="#dbeafe" stroke="#2563eb" stroke-dasharray="4,2"/>
        <text x="${1.8 * es}" y="${0.25 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e40af">A1 頂角 45° 斜掛收邊線（z = 247.6 cm）</text>
        <!-- A1 Left standard panel (60x120, y=5..65, z=103.5..223.5) -->
        <rect x="${0.05 * es}" y="${0.665 * es}" width="${0.60 * es}" height="${1.20 * es}" fill="#7d8590" fill-opacity="0.32" stroke="#334155" stroke-width="1.5"/>
        <text x="${0.35 * es}" y="${1.26 * es}" text-anchor="middle" font-size="9" font-weight="700" fill="#1e293b">60×120</text>
        <!-- A1 Custom window left (110.5 x 144.1) -->
        <rect x="${0.695 * es}" y="${0.424 * es}" width="${1.105 * es}" height="${1.441 * es}" fill="#4a909e" fill-opacity="0.32" stroke="#0e7490" stroke-width="1.5"/>
        <text x="${1.247 * es}" y="${1.15 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#155e75">110.5×144.1</text>
        <!-- A1 Custom window right (91.5 x 144.1) -->
        <rect x="${1.800 * es}" y="${0.424 * es}" width="${0.915 * es}" height="${1.441 * es}" fill="#5b7fa6" fill-opacity="0.32" stroke="#1d4ed8" stroke-width="1.5"/>
        <text x="${2.257 * es}" y="${1.15 * es}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e3a8a">91.5×144.1</text>
        <!-- A1 Custom door x2 (88.5 x 123.8 each, z=0..247.6) -->
        <rect x="${2.715 * es}" y="${0.424 * es}" width="${0.885 * es}" height="${1.238 * es}" fill="#5b8a72" fill-opacity="0.34" stroke="#166534" stroke-width="1.5"/>
        <rect x="${2.715 * es}" y="${1.662 * es}" width="${0.885 * es}" height="${1.238 * es}" fill="#5b8a72" fill-opacity="0.34" stroke="#166534" stroke-width="1.5"/>
        <text x="${3.157 * es}" y="${1.08 * es}" text-anchor="middle" font-size="9" font-weight="700" fill="#14532d">88.5×123.8</text>
        <text x="${3.157 * es}" y="${2.32 * es}" text-anchor="middle" font-size="9" font-weight="700" fill="#14532d">88.5×123.8</text>
        <text x="${1.80 * es}" y="${2.9 * es + 18}" text-anchor="middle" font-size="9.5" fill="#475569">A1 客製板厚 5 cm，頂緣齊平 z = 247.6 cm</text>
      </g>
    </svg>
  `;

  // B1 & B2 long wall elevation (590 x 290 cm)
  const ls = 98;
  const lx = 64;
  const panelXs = [1.40, 2.45, 3.55, 4.35];
  const longPanels = panelXs
    .map(
      (px, idx) => `
      <rect x="${(px - 0.30) * ls}" y="${0.85 * ls * 0.55}" width="${0.60 * ls}" height="${1.20 * ls * 0.55}" fill="#7d8590" fill-opacity="0.32" stroke="#334155" stroke-width="1.5"/>
      <text x="${px * ls}" y="${1.42 * ls * 0.55}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e293b">#${idx + 1} (60×120)</text>
      <text x="${px * ls}" y="${2.90 * ls * 0.55 + 15}" text-anchor="middle" font-size="9.5" fill="#334155">中心 ${Math.round(px * 100)} cm</text>
    `
    )
    .join('');

  const longSvg = `
    <svg viewBox="0 0 700 225" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(${lx}, 26)">
        <text x="0" y="-10" font-size="11.5" font-weight="700" fill="#18202c">B1 左長牆 ／ B2 右長牆對稱立面（長 590 × 高 290 cm，各 4 片常規板離牆 7.5 cm）</text>
        <rect x="0" y="0" width="${5.90 * ls}" height="${2.90 * ls * 0.55}" fill="#f8fafc" stroke="#18202c" stroke-width="1.8"/>
        <!-- Beam A1 end section -->
        <rect x="${4.615 * ls}" y="0" width="${0.265 * ls}" height="${0.345 * ls * 0.55}" fill="#cbd5e1" stroke="#64748b"/>
        <!-- Outlet height reference line z=35cm -->
        <line x1="0" y1="${2.55 * ls * 0.55}" x2="${5.90 * ls}" y2="${2.55 * ls * 0.55}" stroke="#ea580c" stroke-width="1.2" stroke-dasharray="4,3"/>
        <text x="${5.84 * ls}" y="${2.55 * ls * 0.55 - 4}" text-anchor="end" font-size="9" fill="#c2410c">插座中心線 z = 35 cm（距板底 50 cm）</text>
        ${longPanels}
        ${dimLine(0, 0.85 * ls * 0.55, 0, 2.05 * ls * 0.55, '高 120cm', -12, '#334155')}
        ${dimLine(0, 2.05 * ls * 0.55, 0, 2.90 * ls * 0.55, '離地 85cm', -12, '#334155')}
      </g>
    </svg>
  `;

  return (
    cardWrap('2D A2 入口牆與 A1 後封牆立面尺寸圖', '標示 7 塊客製封門窗板與 2 片左實牆常規板（單位：cm）', shortSvg) +
    cardWrap('2D B1 / B2 長牆對稱立面尺寸圖', '左右長牆各 4 片 60 × 120 × 5 cm（離牆 7.5 cm），中心距 A2 入口牆量測', longSvg)
  );
}

/* ============================================================================
 * Shared Page Bootstrap for Individual Trade Pages
 * ============================================================================ */
export function initTradePage(config) {
  const canvas = document.getElementById('canvas-3d');
  const pane2d = document.getElementById('pane-2d');
  const stage = document.getElementById('trade-stage');

  const viewer = new StudioConstructionViewer(canvas, {
    mode: config.mode,
    defaultCamera: config.defaultCamera || 'iso',
  });

  renderBlueprints(config.mode, pane2d);

  // View mode tabs (split / 3d / 2d)
  const tabs = document.querySelectorAll('.view-tab');
  const setStageMode = (m) => {
    stage.classList.remove('stage-mode-split', 'stage-mode-3d', 'stage-mode-2d');
    stage.classList.add(`stage-mode-${m}`);
    tabs.forEach((b) => b.classList.toggle('active', b.dataset.view === m));
    setTimeout(() => viewer.resize(), 30);
  };
  tabs.forEach((btn) => btn.addEventListener('click', () => setStageMode(btn.dataset.view)));
  // On narrow mobile screens default to 3D tab for clean single-pane scrolling; desktop defaults to split
  setStageMode(window.innerWidth <= 900 ? '3d' : 'split');

  // Camera buttons
  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.addEventListener('click', () => viewer.setCameraPreset(btn.dataset.cam));
  });

  // Layer toggles
  const bindToggle = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', (e) => fn(e.target.checked));
  };
  bindToggle('chk-autohide', (v) => viewer.setAutoHideWall(v));
  bindToggle('chk-labels', (v) => viewer.setShowLabels(v));
  bindToggle('chk-layer-elec', (v) => viewer.setLayerVisible('electrical', v));
  bindToggle('chk-layer-cloud', (v) => viewer.setLayerVisible('ceilingAcoustic', v));
  bindToggle('chk-layer-ac', (v) => viewer.setLayerVisible('ac', v));
  bindToggle('chk-layer-wallref', (v) => viewer.setLayerVisible('wallAcousticRef', v));

  return viewer;
}

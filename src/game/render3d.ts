import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import holoPngUrl from '../assets/holo.png';
import { NEWT } from './config.ts';
import type { Enemy, Tile, TurretInstance } from './types.ts';

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface TurretVisual {
  defId: string;
  root: THREE.Group;
  yaw: THREE.Group;
  recoil: THREE.Group;
  spin: THREE.Group | null;
  muzzle: THREE.Object3D | null;
  g: THREE.MeshStandardMaterial;
  pips: THREE.Group | null;
  upgrade: THREE.Group | null;
  level: number;
  kick: number;
  flash: number;
  spinSpeed: number;
  targetYaw: number;
  t: number;
  tip: (p: THREE.Object3D, x: number, y: number, z: number) => void;
}

interface SceneEntry {
  kind: string | number;
  root: THREE.Group;
  head?: THREE.Group;
  spin?: THREE.Group;
  el?: THREE.Group;
  rotor?: THREE.Group;
  plane?: THREE.Mesh;
  beam?: THREE.Mesh;
  v?: TurretVisual;
  pwrMark?: THREE.Group;
  _pwrBase?: number;
  gx: number;
  gy: number;
}

export class IsometricRenderer3D {
  readonly isSoftwareGl: boolean;
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.OrthographicCamera | null = null;
  private envTex: THREE.Texture | null = null;
  private holoTex: THREE.Texture | null = null;
  private entries = new Map<string, SceneEntry>();
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  private ready = false;
  private dirty = true;
  private lastRender = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.isSoftwareGl = detectSoftwareGl();
    this.init();
  }

  private M3(c: number, m = 0.2, r = 0.55): THREE.MeshStandardMaterial {
    const k = `m3_${c}_${m}_${r}`;
    if (!this.matCache.has(k)) {
      this.matCache.set(k, new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r }));
    }
    return this.matCache.get(k)!;
  }

  private matStd(c: number, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    const k = `s_${c}_${JSON.stringify(o)}`;
    if (!this.matCache.has(k)) {
      this.matCache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.35, ...o }));
    }
    return this.matCache.get(k)!;
  }

  private addMesh(
    p: THREE.Object3D,
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    p.add(o);
    return o;
  }

  private bx3(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    return o;
  }

  private cy3(rt: number, rb: number, h: number, s: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, s), m);
    o.position.set(x, y, z);
    return o;
  }

  private barrel3(r: number, len: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Group {
    const g = new THREE.Group();
    const o = this.cy3(r, r, len, 10, m);
    o.rotation.x = Math.PI / 2;
    o.position.z = len / 2;
    const tip = this.cy3(r * 1.25, r * 1.25, len * 0.14, 10, this.M3(0x1f2228, 0.7, 0.3));
    tip.rotation.x = Math.PI / 2;
    tip.position.z = len * 0.94;
    g.add(o, tip);
    g.position.set(x, y, z);
    return g;
  }

  private base3(): THREE.Group {
    const g = new THREE.Group();
    const stone = this.M3(0x454b52, 0.15, 0.8);
    const steel = this.M3(0x6e7680, 0.75, 0.35);
    const grey = this.M3(0x889098, 0.45, 0.5);
    g.add(this.cy3(1.5, 1.5, 0.24, 8, stone, 0, 0.12, 0));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.055, 6, 8), steel);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.25;
    g.add(rim);
    g.add(this.cy3(1.45, 1.5, 0.16, 8, stone, 0, 0.25, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const b = this.bx3(0.62, 0.26, 0.18, steel, sx * 1.12, 0.42, sz * 1.12);
        b.rotation.y = (Math.PI / 4) * sx * sz;
        g.add(b);
      }
    }
    g.add(this.cy3(1.02, 1.2, 0.52, 8, stone, 0, 0.68, 0), this.cy3(0.78, 0.96, 0.38, 8, grey, 0, 1.02, 0));
    return g;
  }

  private makeT1(): SceneEntry {
    const root = new THREE.Group();
    const head = new THREE.Group();
    const spin = new THREE.Group();
    const orange = this.M3(0xc87236, 0.4, 0.45);
    const steel = this.M3(0x6e7680, 0.75, 0.35);
    const dark = this.M3(0x282c32, 0.55, 0.45);
    const gunm = this.M3(0x2f343c, 0.85, 0.25);

    head.position.y = 1.1;
    root.add(this.base3(), head);
    head.add(
      this.bx3(1.1, 0.65, 1.25, orange, 0, 0.38, -0.05),
      this.bx3(0.95, 0.3, 1, orange, 0, 0.8, -0.1),
      this.bx3(0.2, 0.45, 0.7, steel, 0.62, 0.3, 0),
      this.bx3(0.2, 0.45, 0.7, steel, -0.62, 0.3, 0),
      this.bx3(0.5, 0.25, 0.3, dark, 0, 0.4, -0.7),
    );
    const gun = new THREE.Group();
    gun.position.set(0, 0.45, 0.6);
    head.add(gun);
    gun.add(spin);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spin.add(this.barrel3(0.065, 1.2, gunm, Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.1));
    }
    const sh = this.cy3(0.27, 0.27, 0.5, 12, steel);
    sh.rotation.x = Math.PI / 2;
    sh.position.z = 0.3;
    gun.add(sh);
    const tip = this.cy3(0.25, 0.25, 0.1, 12, dark);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.3;
    gun.add(tip);
    return { root, head, spin, kind: 1, gx: 0, gy: 0 };
  }

  private makeT2(): SceneEntry {
    const root = new THREE.Group();
    const head = new THREE.Group();
    const el = new THREE.Group();
    const rec = new THREE.Group();
    const steel = this.M3(0x6e7680, 0.75, 0.35);
    const grey = this.M3(0x889098, 0.45, 0.5);
    const dark = this.M3(0x282c32, 0.55, 0.45);
    const gunm = this.M3(0x2f343c, 0.85, 0.25);

    head.position.y = 1.1;
    root.add(this.base3(), head);
    head.add(
      this.cy3(0.75, 0.8, 0.25, 12, steel, 0, 0.12, 0),
      this.bx3(0.18, 0.9, 0.9, grey, 0.45, 0.65, -0.1),
      this.bx3(0.18, 0.9, 0.9, grey, -0.45, 0.65, -0.1),
    );
    el.position.set(0, 0.85, 0);
    el.rotation.x = -0.75;
    head.add(el);
    el.add(rec);
    rec.add(this.bx3(0.7, 0.5, 0.9, steel, 0, 0, -0.1), this.bx3(0.5, 0.4, 0.4, dark, 0, 0, -0.65));
    for (const x of [-0.32, -0.12, 0.12, 0.32]) rec.add(this.barrel3(0.075, 2.2, gunm, x, 0, 0.3));
    rec.add(this.bx3(0.85, 0.2, 0.2, dark, 0, 0, 1.6));
    return { root, head, el, kind: 2, gx: 0, gy: 0 };
  }

  private makeWT(): SceneEntry {
    const root = new THREE.Group();
    const rotor = new THREE.Group();
    const nac = new THREE.Group();
    const white = this.M3(0xd8dde2, 0.2, 0.55);
    const steel = this.M3(0x6e7680, 0.75, 0.35);
    const grey = this.M3(0x889098, 0.45, 0.5);
    const dark = this.M3(0x282c32, 0.55, 0.45);
    const orange = this.M3(0xc87236, 0.4, 0.45);

    root.add(this.base3());
    root.add(this.cy3(0.5, 0.62, 0.22, 8, steel, 0, 1.2, 0), this.cy3(0.14, 0.3, 3.1, 10, grey, 0, 2.8, 0));
    nac.position.y = 4.45;
    root.add(nac);
    nac.add(
      this.bx3(0.52, 0.5, 1.2, steel, 0, 0, -0.05),
      this.bx3(0.4, 0.18, 0.8, dark, 0, 0.32, -0.1),
      this.bx3(0.12, 0.12, 0.5, grey, 0, 0, -0.85),
    );
    rotor.position.z = 0.66;
    nac.add(rotor);
    const hub = this.cy3(0.19, 0.19, 0.3, 12, orange);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    const nose = this.cy3(0.02, 0.18, 0.28, 12, orange);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.3;
    rotor.add(nose);
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Group();
      b.rotation.z = (k * Math.PI * 2) / 3;
      const bl = this.cy3(0.03, 0.11, 2.1, 6, white, 0, 1.2, 0);
      bl.scale.z = 0.3;
      bl.rotation.y = 0.15;
      b.add(bl);
      rotor.add(b);
    }
    return { root, rotor, kind: 3, gx: 0, gy: 0 };
  }

  private makeHolo(): SceneEntry {
    const root = new THREE.Group();
    const head = new THREE.Group();
    head.position.y = 1.0;
    root.add(this.base3(), head);
    const cyan = this.M3(0x5ac8ff, 0.3, 0.35);
    const steel = this.M3(0x6e7680, 0.75, 0.35);
    const dark = this.M3(0x282c32, 0.55, 0.45);
    head.add(this.cy3(0.62, 0.72, 0.26, 12, steel, 0, 0.13, 0), this.cy3(0.42, 0.54, 0.14, 12, dark, 0, 0.33, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.055, 8, 18), cyan);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.41;
    head.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 0.36, 3.2, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x6cd8ff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 2.05;
    head.add(beam);

    if (!this.holoTex) {
      this.holoTex = new THREE.TextureLoader().load(holoPngUrl);
      this.holoTex.colorSpace = THREE.SRGBColorSpace;
      this.holoTex.generateMipmaps = true;
      this.holoTex.minFilter = THREE.LinearFilter;
      this.holoTex.magFilter = THREE.LinearFilter;
    }
    const imgW = 3.62;
    const imgH = imgW * (452 / 360);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(imgW, imgH),
      new THREE.MeshBasicMaterial({
        map: this.holoTex,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    plane.position.y = 2.72;
    head.add(plane);
    return { root, head, plane, beam, kind: 4, gx: 0, gy: 0 };
  }

  private buildNewTurret(defId: string, level = 1): TurretVisual | null {
    const STEEL = 0x5a6270;
    const DARK = 0x2b2f38;
    const ACC: Record<string, number> = {
      gatling: 0xffb347,
      plasma: 0x66ffcc,
      laser: 0xff4d4d,
      tesla: 0xb388ff,
      mortar: 0xffa726,
      flak: 0xffd54f,
      sam: 0xff7043,
      emp: 0x40c4ff,
      railgun: 0x82b1ff,
      cryo: 0xa5f3ff,
    };
    if (!ACC[defId]) return null;

    const gMat = new THREE.MeshStandardMaterial({
      color: ACC[defId],
      emissive: ACC[defId],
      emissiveIntensity: 1.2,
      roughness: 0.3,
    });

    const v: TurretVisual = {
      defId,
      root: new THREE.Group(),
      yaw: new THREE.Group(),
      recoil: new THREE.Group(),
      spin: null,
      muzzle: null,
      g: gMat,
      pips: null,
      upgrade: null,
      level: 0,
      kick: 0,
      flash: 0,
      spinSpeed: 0,
      targetYaw: 0,
      t: Math.random() * 6,
      tip: (p, x, y, z) => {
        v.muzzle = new THREE.Object3D();
        v.muzzle.position.set(x, y, z);
        p.add(v.muzzle);
      },
    };
    v.yaw.add(v.recoil);
    v.root.add(v.yaw);

    const baseRing = this.addMesh(v.root, new THREE.CylinderGeometry(0.42, 0.46, 0.18, 8), this.matStd(DARK), 0, 0.09, 0);
    void baseRing;
    const torus = this.addMesh(v.root, new THREE.TorusGeometry(0.4, 0.025, 6, 24), v.g, 0, 0.19, 0);
    torus.rotation.x = Math.PI / 2;

    const gun = (p: THREE.Object3D, r: number, len: number, m: THREE.Material, x: number, y: number, z: number) => {
      const o = this.addMesh(p, new THREE.CylinderGeometry(r, r, len, 10), m, x, y, z);
      o.rotation.x = Math.PI / 2;
      return o;
    };
    const tipCone = (p: THREE.Object3D, r: number, h: number, m: THREE.Material, x: number, y: number, z: number) => {
      const o = this.addMesh(p, new THREE.ConeGeometry(r, h, 8), m, x, y, z);
      o.rotation.x = Math.PI / 2;
      return o;
    };
    const tilted = (y: number, ang: number) => {
      const g = new THREE.Group();
      g.position.set(0, y, 0);
      g.rotation.x = -ang;
      v.yaw.add(g);
      v.recoil = new THREE.Group();
      g.add(v.recoil);
    };

    switch (defId) {
      case 'gatling': {
        this.addMesh(v.yaw, new THREE.BoxGeometry(0.5, 0.3, 0.45), this.matStd(STEEL), 0, 0.5, -0.05);
        v.spin = new THREE.Group();
        v.spin.position.set(0, 0.55, 0.2);
        v.recoil.add(v.spin);
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * 6.2832;
          gun(v.spin, 0.035, 0.7, this.matStd(DARK), Math.cos(t) * 0.11, Math.sin(t) * 0.11, 0.25);
        }
        v.tip(v.recoil, 0, 0.55, 0.62);
        break;
      }
      case 'plasma': {
        this.addMesh(v.yaw, new THREE.SphereGeometry(0.34, 14, 10), this.matStd(STEEL), 0, 0.5, 0);
        this.addMesh(v.yaw, new THREE.SphereGeometry(0.13, 10, 8), v.g, 0, 0.84, -0.05);
        gun(v.recoil, 0.14, 0.55, this.matStd(DARK), 0, 0.55, 0.4);
        this.addMesh(v.recoil, new THREE.TorusGeometry(0.16, 0.04, 8, 14), v.g, 0, 0.55, 0.68);
        v.tip(v.recoil, 0, 0.55, 0.72);
        break;
      }
      case 'laser': {
        this.addMesh(v.yaw, new THREE.BoxGeometry(0.45, 0.4, 0.5), this.matStd(STEEL), 0, 0.5, -0.05);
        gun(v.recoil, 0.08, 0.6, this.matStd(DARK), 0, 0.58, 0.4);
        tipCone(v.recoil, 0.12, 0.22, v.g, 0, 0.58, 0.78);
        v.tip(v.recoil, 0, 0.58, 0.92);
        break;
      }
      case 'tesla': {
        this.addMesh(v.yaw, new THREE.CylinderGeometry(0.18, 0.28, 0.5, 12), this.matStd(STEEL), 0, 0.35, 0);
        for (let i = 0; i < 3; i++) {
          const coil = this.addMesh(
            v.yaw,
            new THREE.TorusGeometry(0.21 - i * 0.03, 0.035, 6, 14),
            v.g,
            0,
            0.5 + i * 0.17,
            0,
          );
          coil.rotation.x = Math.PI / 2;
        }
        this.addMesh(v.recoil, new THREE.SphereGeometry(0.16, 12, 10), v.g, 0, 1.05, 0);
        v.tip(v.recoil, 0, 1.05, 0);
        break;
      }
      case 'mortar': {
        this.addMesh(v.yaw, new THREE.CylinderGeometry(0.38, 0.42, 0.3, 8), this.matStd(STEEL), 0, 0.3, 0);
        tilted(0.5, 1.0);
        gun(v.recoil, 0.2, 0.8, this.matStd(DARK), 0, 0, 0.3);
        this.addMesh(v.recoil, new THREE.TorusGeometry(0.2, 0.04, 6, 14), v.g, 0, 0, 0.72);
        v.tip(v.recoil, 0, 0, 0.8);
        break;
      }
      case 'flak': {
        this.addMesh(v.yaw, new THREE.BoxGeometry(0.5, 0.3, 0.5), this.matStd(STEEL), 0, 0.4, 0);
        tilted(0.6, 0.8);
        for (const x of [-0.12, 0.12]) {
          gun(v.recoil, 0.06, 0.8, this.matStd(DARK), x, 0, 0.4);
          this.addMesh(v.recoil, new THREE.SphereGeometry(0.07, 8, 6), v.g, x, 0, 0.82);
        }
        v.tip(v.recoil, 0, 0, 0.86);
        break;
      }
      case 'sam': {
        this.addMesh(v.yaw, new THREE.BoxGeometry(0.6, 0.35, 0.55), this.matStd(STEEL), 0, 0.45, 0);
        tilted(0.7, 0.6);
        for (const x of [-0.14, 0.14]) {
          for (const y of [-0.14, 0.14]) {
            gun(v.recoil, 0.07, 0.6, this.matStd(DARK), x, y, 0.3);
            tipCone(v.recoil, 0.07, 0.16, v.g, x, y, 0.68);
          }
        }
        v.tip(v.recoil, 0, 0, 0.78);
        break;
      }
      case 'emp': {
        this.addMesh(v.yaw, new THREE.CylinderGeometry(0.12, 0.2, 0.45, 12), this.matStd(STEEL), 0, 0.3, 0);
        const dish = this.addMesh(
          v.yaw,
          new THREE.ConeGeometry(0.42, 0.26, 16, 1, true),
          this.matStd(STEEL, { side: THREE.DoubleSide }),
          0,
          0.7,
          0,
        );
        dish.rotation.x = Math.PI;
        this.addMesh(v.yaw, new THREE.SphereGeometry(0.13, 10, 8), v.g, 0, 0.78, 0);
        v.tip(v.recoil, 0, 0.8, 0);
        break;
      }
      case 'railgun': {
        this.addMesh(v.yaw, new THREE.BoxGeometry(0.5, 0.3, 0.7), this.matStd(STEEL), 0, 0.45, -0.1);
        for (const x of [-0.1, 0.1]) {
          this.addMesh(v.recoil, new THREE.BoxGeometry(0.08, 0.1, 1.3), this.matStd(DARK), x, 0.6, 0.5);
        }
        this.addMesh(v.recoil, new THREE.BoxGeometry(0.05, 0.04, 1.1), v.g, 0, 0.6, 0.5);
        v.tip(v.recoil, 0, 0.6, 1.15);
        break;
      }
      case 'cryo': {
        this.addMesh(v.yaw, new THREE.BoxGeometry(0.42, 0.3, 0.42), this.matStd(STEEL), 0, 0.45, 0);
        gun(v.recoil, 0.1, 0.5, this.matStd(DARK), 0, 0.6, 0.3);
        const gem = this.addMesh(v.recoil, new THREE.OctahedronGeometry(0.17), v.g, 0, 0.6, 0.62);
        gem.scale.set(0.8, 0.8, 1.6);
        v.tip(v.recoil, 0, 0.6, 0.85);
        break;
      }
    }

    this.setTurretLevel(v, level);
    return v;
  }

  private setTurretLevel(v: TurretVisual, level: number): void {
    v.level = level;
    if (v.pips) v.root.remove(v.pips);
    v.pips = new THREE.Group();
    const goldMat = this.matStd(0xffd54f, { emissive: 0x806000 });
    for (let i = 1; i < level; i++) {
      this.addMesh(v.pips, new THREE.SphereGeometry(0.05, 8, 6), goldMat, -0.1 + i * 0.2 - 0.2, 0.22, 0.44);
    }
    v.root.add(v.pips);

    if (v.upgrade) {
      v.root.remove(v.upgrade);
      v.upgrade.traverse((o) => {
        if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
      });
    }
    v.upgrade = new THREE.Group();
    v.root.add(v.upgrade);
    if (level <= 1) return;

    const U = v.upgrade;
    const A = v.g;
    const armor = this.matStd(0x3d4653);
    const dark = this.matStd(0x2b2f38);
    this.addMesh(U, new THREE.CylinderGeometry(0.48, 0.5, 0.1, 12), armor, 0, 0.22, 0);
    const r2 = this.addMesh(U, new THREE.TorusGeometry(0.45, 0.035, 6, 24), A, 0, 0.28, 0);
    r2.rotation.x = Math.PI / 2;
    this.addMesh(U, new THREE.SphereGeometry(0.075, 10, 8), A, 0, 0.34, 0);
    for (const x of [-0.42, 0.42]) {
      this.addMesh(U, new THREE.BoxGeometry(0.13, 0.18, 0.3), armor, x, 0.42, -0.02);
      this.addMesh(U, new THREE.BoxGeometry(0.05, 0.06, 0.18), A, x, 0.47, 0.15);
    }
    if (level < 3) return;
    this.addMesh(U, new THREE.CylinderGeometry(0.56, 0.58, 0.12, 12), dark, 0, 0.3, 0);
    const r3a = this.addMesh(U, new THREE.TorusGeometry(0.53, 0.045, 8, 28), goldMat, 0, 0.37, 0);
    r3a.rotation.x = Math.PI / 2;
    const r3b = this.addMesh(U, new THREE.TorusGeometry(0.4, 0.025, 6, 24), A, 0, 0.78, 0);
    r3b.rotation.x = Math.PI / 2;
    for (const x of [-0.36, 0.36]) {
      for (const z of [-0.3, 0.3]) {
        this.addMesh(U, new THREE.BoxGeometry(0.16, 0.22, 0.18), armor, x, 0.48, z);
        this.addMesh(U, new THREE.SphereGeometry(0.045, 8, 6), A, x, 0.62, z);
      }
    }
    this.addMesh(U, new THREE.OctahedronGeometry(0.12, 0), A, 0, 0.9, 0);
  }

  private animateTurretVisual(v: TurretVisual, dt: number): void {
    v.t += dt;
    v.kick = Math.max(0, v.kick - dt * 6);
    v.flash = Math.max(0, v.flash - dt * 5);
    v.recoil.position.z = -0.12 * v.kick;
    v.g.emissiveIntensity = 1.0 + 2.2 * v.flash + 0.25 * Math.sin(v.t * 3);
    v.spinSpeed *= Math.exp(-dt * 3);
    if (v.spin) v.spin.rotation.z += v.spinSpeed * dt;
    const d = Math.atan2(Math.sin(v.targetYaw - v.yaw.rotation.y), Math.cos(v.targetYaw - v.yaw.rotation.y));
    v.yaw.rotation.y += d * Math.min(1, dt * 12);
  }

  private ensurePwrMark(q: SceneEntry): THREE.Group {
    if (q.pwrMark) return q.pwrMark;
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.95, depthTest: false }),
    );
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffcc00, transparent: true, opacity: 0.35, depthTest: false }),
    );
    g.add(glow, core);
    g.position.set(0, 2.4, 0);
    g.renderOrder = 999;
    q.root.add(g);
    q.pwrMark = g;
    return g;
  }

  private init(): void {
    try {
      const r = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      r.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      r.setClearColor(0x000000, 0);

      const sc = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(r);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      sc.environment = this.envTex;
      pmrem.dispose();

      sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3a30, 1.0));
      const sun = new THREE.DirectionalLight(0xfff1d6, 1.15);
      sun.position.set(4, 8, 6);
      sc.add(sun);
      const rim = new THREE.DirectionalLight(0x6a8cff, 0.4);
      rim.position.set(-5, 3, -3);
      sc.add(rim);

      const cam = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 8000);
      cam.position.set(0, 0, 4000);

      this.renderer = r;
      this.scene = sc;
      this.camera = cam;
      this.ready = true;
    } catch (err) {
      console.warn('3D layer disabled:', err);
      this.ready = false;
    }
  }

  get isReady(): boolean {
    return this.ready;
  }

  markDirty(): void {
    this.dirty = true;
  }

  triggerTurretFire(x: number, y: number): void {
    const q = this.entries.get(`${x},${y}`);
    if (q?.v) {
      q.v.kick = 1;
      q.v.flash = 1;
      q.v.spinSpeed = 14;
    }
  }

  resize(W: number, H: number): void {
    if (!this.ready || !this.renderer || !this.camera) return;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(W, H, false);
    this.camera.left = 0;
    this.camera.right = W;
    this.camera.top = 0;
    this.camera.bottom = -H;
    this.camera.near = 1;
    this.camera.far = 8000;
    this.camera.position.set(0, 0, 4000);
    this.camera.rotation.set(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;
    this.dirty = true;
  }

  clearAll(): void {
    if (!this.scene) return;
    for (const [, q] of this.entries) {
      this.scene.remove(q.root);
    }
    this.entries.clear();
    this.dirty = true;
  }

  renderFrame(params: {
    G: Tile[][];
    N: number;
    tw: number;
    th: number;
    ox: number;
    oy: number;
    PWR: boolean[][];
    TSM: Map<string, TurretInstance>;
    E: Enemy[];
    paused: boolean;
    busy: boolean;
    force?: boolean;
  }): void {
    if (!this.ready || !this.renderer || !this.scene || !this.camera) return;
    const { G, N, tw, th, ox, oy, PWR, TSM, E, paused, busy, force = false } = params;
    if (paused && !force) return;
    const now = performance.now();
    const minInterval = this.isSoftwareGl ? 120 : busy ? 110 : 50;
    if (!force && now - this.lastRender < minInterval) return;

    if (this.dirty || force || !busy) {
      this.sync(G, N, tw, th, ox, oy, PWR, TSM, force);
    }
    this.lastRender = now;

    for (const [, q] of this.entries) {
      if (q.v) {
        const st = TSM.get(`${q.gx},${q.gy}`);
        const tg = st && st._target;
        if (tg && tg.alive && !st.disabled) {
          const ex = tg.x - q.gx;
          const ey = tg.y - q.gy;
          q.v.targetYaw = Math.atan2(ex - ey, ex + ey) - Math.PI / 4;
        }
        const lv = Math.max(1, (G[q.gx]?.[q.gy]?.t | 0) || 1);
        if (q.v.level !== lv) this.setTurretLevel(q.v, lv);
        q.root.scale.setScalar(tw * 1.05 * (1 + 0.06 * (lv - 1)));
        this.animateTurretVisual(q.v, 0.04);
      } else if (q.kind === 3 && q.rotor) {
        q.rotor.rotation.z -= 0.06;
      } else if (q.kind === 4 && q.plane && q.beam) {
        const on = !!(PWR[q.gx]?.[q.gy]);
        q.plane.visible = on;
        q.beam.visible = on;
        if (on) {
          q.plane.quaternion.copy(q.root.quaternion).invert();
          const mat = q.plane.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.96 + 0.03 * Math.sin(now / 110) - (Math.random() < 0.02 ? 0.08 : 0);
          q.plane.position.y = 2.72 + Math.sin(now / 700) * 0.025;
        }
      } else if (q.head) {
        let b: Enemy | null = null;
        let bd = 64;
        for (const e of E) {
          if (!e.alive) continue;
          const d = (e.x - q.gx) ** 2 + (e.y - q.gy) ** 2;
          if (d < bd) {
            bd = d;
            b = e;
          }
        }
        if (b) {
          const ex = b.x - q.gx;
          const ey = b.y - q.gy;
          q.head.rotation.y = Math.atan2(ex - ey, ex + ey) - Math.PI / 4;
          if (q.spin) q.spin.rotation.z += 0.5;
        }
      }

      if (q.pwrMark && q.pwrMark.visible) {
        const pulse = 0.65 + 0.35 * Math.sin(now / 180);
        const b = q._pwrBase || 1;
        q.pwrMark.scale.setScalar(b * pulse);
        q.pwrMark.children.forEach((ch, idx) => {
          const m = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (m) m.opacity = idx === 0 ? 0.25 * pulse : 0.9;
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  private sync(
    G: Tile[][],
    N: number,
    tw: number,
    th: number,
    ox: number,
    oy: number,
    PWR: boolean[][],
    TSM: Map<string, TurretInstance>,
    force: boolean,
  ): void {
    if (!this.scene) return;
    if (!force && !this.dirty) return;
    const wanted = new Set<string>();
    const iso = (x: number, y: number): [number, number] => [ox + (x - y) * (tw / 2), oy + (x + y) * (th / 2)];

    for (let x = 0; x < N; x++) {
      for (let y = 0; y < N; y++) {
        const t = G[x][y];
        if (!t || !(t.z === 't1' || t.z === 't2' || t.z === 'p' || t.z === 'ho' || NEWT[t.z || ''])) {
          continue;
        }
        const key = `${x},${y}`;
        const kind: string | number = NEWT[t.z!] ? t.z! : t.z === 't1' ? 1 : t.z === 'p' ? 3 : t.z === 'ho' ? 4 : 2;
        wanted.add(key);

        let q = this.entries.get(key);
        if (!q || q.kind !== kind) {
          if (q) this.scene.remove(q.root);
          if (NEWT[String(kind)]) {
            const v = this.buildNewTurret(NEWT[String(kind)], Math.max(1, (t.t | 0) || 1))!;
            q = { kind, root: v.root, v, gx: x, gy: y };
          } else if (kind === 1) {
            q = this.makeT1();
          } else if (kind === 3) {
            q = this.makeWT();
          } else if (kind === 4) {
            q = this.makeHolo();
          } else {
            q = this.makeT2();
          }
          this.entries.set(key, q);
          this.scene.add(q.root);
        }

        const [sx, sy] = iso(x, y);
        q.root.position.set(sx, -(sy + th * 0.5), (x + y) * tw * 0.3);
        const lv = (TSM.get(key)?.level ?? 1) - 1;
        const scaleMult = NEWT[String(kind)]
          ? 1.05 * (1 + 0.09 * lv)
          : kind === 1
            ? 0.36
            : kind === 3
              ? 0.3
              : kind === 4
                ? 0.25
                : 0.38;
        q.root.scale.setScalar(tw * scaleMult);
        q.root.rotation.set(0.52, Math.PI / 4, 0);
        q.gx = x;
        q.gy = y;

        if (NEWT[t.z!] || t.z === 't1' || t.z === 't2') {
          const mk = this.ensurePwrMark(q);
          const st = NEWT[t.z!] ? TSM.get(key) : null;
          const has = !!(PWR[x]?.[y]);
          mk.visible = !has || !!(st && st.disabled);
          const s = q.root.scale.x || 1;
          const inv = 1 / Math.max(0.001, s);
          const base = (0.55 * Math.max(8, tw)) / 28;
          q._pwrBase = inv * base;
          mk.scale.setScalar(q._pwrBase);
          mk.position.set(0, 2.2 * inv * base * 4, 0);
        } else if (q.pwrMark) {
          q.pwrMark.visible = false;
        }
      }
    }

    for (const [key, q] of this.entries) {
      if (!wanted.has(key)) {
        this.scene.remove(q.root);
        this.entries.delete(key);
      }
    }
    this.dirty = false;
  }

  dispose(): void {
    this.clearAll();
    this.matCache.forEach((m) => m.dispose());
    this.matCache.clear();
    if (this.envTex) {
      this.envTex.dispose();
      this.envTex = null;
    }
    if (this.holoTex) {
      this.holoTex.dispose();
      this.holoTex = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.ready = false;
  }
}

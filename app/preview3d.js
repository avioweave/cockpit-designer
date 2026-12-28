// preview3d.js - a 3D look at the panel: the cut sheet with its holes, the gauges and devices on it, the room their
// bodies take behind it, and the glareshield with its LED strip. Loaded only when you open the preview (three.js
// is about 700 kB). Drag to turn it, scroll to zoom. A picture to check the idea, not a measuring tool.

import { collectCuts } from './cuts.js';
import { deviceGeometry } from './hardware.js';
import { buildPath, flatten } from './wall.js';
import { tileCells, tileOutline } from './tiling.js';
import { drawGauge } from './catalog.js';
import { drawDevice } from './hardware-draw.js';

let THREE = null;
async function three() {
  if (!THREE) THREE = await import('../vendor/three/three.module.min.js');
  return THREE;
}

// Open a preview on `canvas`. ctx = { profiles, devices, state }. Returns { dispose() }.
export async function openPreview(canvas, layout, ctx) {
  const T = await three();
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); }
  catch (err) { throw new Error(`3D needs WebGL, which this browser turned off (${err.message}).`); }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new T.Scene();
  scene.background = new T.Color('#15181c');
  const W = layout.panel.width, H = layout.panel.height, t = layout.machine?.thickness || 3.175;
  const root = new T.Group();
  root.position.set(-W / 2, H / 2, 0);                 // panel centered on the origin; panel mm (x right, y down) -> y up
  scene.add(root);
  const Y = (y) => -y;

  // ---- the panel sheet, with every hole and slot cut out
  const slots = [];
  const cuts = collectCuts(layout, ctx);
  for (const c of cuts) if (c.kind === 'slot') slots.push({ x: c.shape.x, w: c.shape.w, depth: H - c.shape.y });
  const outline = tileOutline(layout, tileCells(layout, [], [])[0], [], slots);
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, Y(y))));
  for (const c of cuts) {
    if (c.kind === 'slot') continue;
    const s = c.shape, path = new T.Path();
    if (s.type === 'circle') path.absarc(s.cx, Y(s.cy), s.r, 0, Math.PI * 2, true);
    else { path.moveTo(s.x, Y(s.y)); path.lineTo(s.x, Y(s.y + s.h)); path.lineTo(s.x + s.w, Y(s.y + s.h)); path.lineTo(s.x + s.w, Y(s.y)); path.closePath(); }
    shape.holes.push(path);
  }
  const panelMat = new T.MeshStandardMaterial({ color: layout.panel.color || '#20252b', roughness: 0.8, metalness: 0.05 });
  const sheet = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 24 }), panelMat);
  sheet.position.z = -t;
  root.add(sheet);

  // ---- faces: gauges and devices drawn on canvases, laid on the panel as pictures
  const facePlane = (w, h, draw, z) => {
    const px = Math.min(1024, Math.max(64, Math.round(Math.max(w, h) * 4)));
    const c = document.createElement('canvas');
    c.width = Math.round(px * (w / Math.max(w, h))); c.height = Math.round(px * (h / Math.max(w, h)));
    draw(c.getContext('2d'), c.width, c.height, c.width / w);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.6, transparent: true }));
    m.position.z = z;
    return m;
  };
  const behindMat = new T.MeshStandardMaterial({ color: '#7f93ad', transparent: true, opacity: 0.12, depthWrite: false });
  for (const it of layout.items) {
    if (it.kind === 'gauge') {
      const odd = (it.rot || 0) % 180 !== 0, iw = odd ? it.h : it.w, ih = odd ? it.w : it.h;
      const m = facePlane(iw, ih, (g, cw, ch) => drawGauge(g, cw, ch, it.type, ctx.state || {}, it.options || {}), it.profile ? -t - 1 : 0.3);
      m.position.x = it.x + it.w / 2; m.position.y = Y(it.y + it.h / 2);
      m.rotation.z = -((it.rot || 0) * Math.PI) / 180;
      root.add(m);
      if (it.profile) {                                  // an instrument body behind the hole
        const body = new T.Mesh(new T.BoxGeometry(it.w * 0.9, it.h * 0.9, 80), behindMat);
        body.position.set(it.x + it.w / 2, Y(it.y + it.h / 2), -t - 41);
        root.add(body);
      }
    } else if (it.kind === 'device') {
      const p = ctx.devices?.byId[it.device];
      if (!p) continue;
      const g = deviceGeometry(it, p);
      const front = p.kind !== 'slide-in' && g.mount === 'front';
      const m = facePlane(it.w, it.h, (c2, cw, ch, k) => drawDevice(c2, { ...it, x: 0, y: 0 }, p, k, {}), front ? 3.2 : -t - 0.5);
      m.position.x = it.x + it.w / 2; m.position.y = Y(it.y + it.h / 2);
      if (p.kind !== 'slide-in') {
        const plate = new T.Mesh(new T.BoxGeometry(it.w, it.h, 3), new T.MeshStandardMaterial({ color: '#17191c', roughness: 0.5 }));
        plate.position.set(it.x + it.w / 2, Y(it.y + it.h / 2), front ? 1.5 : -t - 2);
        root.add(plate);
        root.add(m);
      }
      if (g.keepout) {
        const k = g.keepout;
        const box = new T.Mesh(new T.BoxGeometry(k.w, k.h, k.depth), behindMat);
        // behind the panel; a slide-in's base reaches a little out in front, where its handle or levers are
        box.position.set(k.x + k.w / 2, Y(k.y + k.h / 2), p.kind === 'slide-in' ? 60 - k.depth / 2 : -t - k.depth / 2);
        root.add(box);
      }
    } else if (it.kind === 'text' || it.kind === 'line' || (it.kind === 'rect' && it.layer !== 'cut')) {
      // engraving as a pale picture on the face
      const x0 = it.kind === 'line' ? Math.min(it.x1, it.x2) - it.width : it.x, y0 = it.kind === 'line' ? Math.min(it.y1, it.y2) - it.width : it.y;
      const w = it.kind === 'line' ? Math.abs(it.x2 - it.x1) + 2 * it.width : it.w, h = it.kind === 'line' ? Math.abs(it.y2 - it.y1) + 2 * it.width : it.h;
      if (w < 0.5 || h < 0.5) continue;
      const m = facePlane(w, h, (g, cw, ch, k) => {
        g.strokeStyle = g.fillStyle = '#e9e3cf'; g.lineCap = 'round';
        if (it.kind === 'text') { g.font = `${it.size * k}px ${it.font || 'sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.text, cw / 2, ch / 2); }
        else if (it.kind === 'line') { g.lineWidth = it.width * k; g.beginPath(); g.moveTo((it.x1 - x0) * k, (it.y1 - y0) * k); g.lineTo((it.x2 - x0) * k, (it.y2 - y0) * k); g.stroke(); }
        else { g.lineWidth = Math.max(1, it.width * k); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, cw - g.lineWidth, ch - g.lineWidth); }
      }, 0.2);
      m.position.set(x0 + w / 2, Y(y0 + h / 2), 0.2);
      root.add(m);
    }
  }

  // ---- the glareshield: plate on top, fascia hanging from its front edge, LED strip under it
  const wall = layout.wall;
  let led = null;
  if (wall?.enabled) {
    const wood = new T.MeshStandardMaterial({ color: '#4a5058', roughness: 0.85, side: T.DoubleSide });
    const segs = buildPath(wall.points);
    const path = flatten(segs, 3);
    const plateShape = new T.Shape([new T.Vector2(wall.points[0].x, 0), ...path.map(([x, z]) => new T.Vector2(x, z)), new T.Vector2(wall.points.at(-1).x, 0)]);
    const plate = new T.Mesh(new T.ExtrudeGeometry(plateShape, { depth: t, bevelEnabled: false }), wood);
    plate.rotation.x = Math.PI / 2;                      // shape (x, z) -> world (x, z); the thickness grows downward
    plate.position.y = t;                                // so lift it: the plate sits on the panel's top edge
    root.add(plate);
    // the fascia: a vertical ribbon along the outline, from the plate down by the wall height
    const pos = [], idx = [];
    path.forEach(([x, z], i) => { pos.push(x, 0, z, x, -wall.height, z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals();
    root.add(new T.Mesh(fg, wood));
    for (const e of [wall.points[0], wall.points.at(-1)]) {          // side pieces
      const side = new T.Mesh(new T.PlaneGeometry(Math.abs(e.z), wall.height), wood);
      side.rotation.y = Math.PI / 2; side.position.set(e.x, -wall.height / 2, e.z / 2);
      root.add(side);
    }
    if (wall.led?.enabled) {
      const x0 = Math.min(...wall.points.map((p) => p.x)), x1 = Math.max(...wall.points.map((p) => p.x));
      led = new T.Mesh(new T.BoxGeometry(x1 - x0 - 10, 1.5, wall.led.width), new T.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffd9a0', emissiveIntensity: 2 }));
      led.position.set((x0 + x1) / 2, -1, wall.led.width / 2 + 2);
      root.add(led);
      const n = Math.max(2, Math.round((x1 - x0) / 250));
      for (let i = 0; i < n; i++) {
        const l = new T.SpotLight('#ffdcae', 60, H * 2, Math.PI / 3, 0.5, 0);
        l.position.set(x0 + ((i + 0.5) * (x1 - x0)) / n, -3, wall.led.width / 2 + 2);
        l.target.position.set(l.position.x, -H * 0.6, 0);
        root.add(l); root.add(l.target);
      }
    }
  }

  const lit = wall?.enabled && wall.led?.enabled;
  scene.add(new T.HemisphereLight('#e8eeff', '#3a3a3a', lit ? 1.4 : 2.2));
  const sun = new T.DirectionalLight('#ffffff', lit ? 1.0 : 1.8);
  sun.position.set(-W * 0.3, H * 1.5, W);
  scene.add(sun);

  const camera = new T.PerspectiveCamera(35, 1, 1, 20000);
  const span = Math.max(W, H) * 0.95;
  const view = { yaw: -0.68, pitch: layout.wall?.enabled ? 0.12 : 0.3, dist: span / (2 * Math.tan((35 * Math.PI) / 360)) };
  const place = () => {
    camera.position.set(view.dist * Math.sin(view.yaw) * Math.cos(view.pitch), view.dist * Math.sin(view.pitch), view.dist * Math.cos(view.yaw) * Math.cos(view.pitch));
    camera.lookAt(0, 0, -20);
  };
  const size = () => {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(Math.max(50, r.width), Math.max(50, r.height), false);
    camera.aspect = Math.max(50, r.width) / Math.max(50, r.height); camera.updateProjectionMatrix();
  };
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }; canvas.setPointerCapture(e.pointerId); };
  const onMove = (e) => { if (!drag) return; view.yaw = drag.yaw - (e.clientX - drag.x) * 0.006; view.pitch = Math.max(-1.2, Math.min(1.35, drag.pitch + (e.clientY - drag.y) * 0.006)); };
  const onUp = () => { drag = null; };
  const onWheel = (e) => { e.preventDefault(); view.dist = Math.max(span * 0.3, Math.min(span * 6, view.dist * (e.deltaY > 0 ? 1.1 : 0.9))); };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('wheel', onWheel, { passive: false });
  let alive = true;
  const ro = new ResizeObserver(size); ro.observe(canvas);
  size();
  const loop = () => { if (!alive) return; place(); renderer.render(scene, camera); requestAnimationFrame(loop); };
  loop();
  return {
    view,
    dispose() {
      alive = false; ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('wheel', onWheel);
      scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
      renderer.dispose();
    },
  };
}

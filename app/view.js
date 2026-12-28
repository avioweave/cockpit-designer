// view.js - the panel canvas: draws the panel, the gauges (live), engraving text/lines/rectangles, cut lines,
// selection handles and snap guides, and turns pointer gestures into edits. The page (main.js) owns the layout,
// the selection and undo; this file calls back into it.
//
// Nothing but selection handles, guide lines, tile seams and red web warnings is drawn over the panel: words go in
// the side panes.

import { bbox, unionBox, moveItem, setBox, hitTest, itemsInRect, center } from './model.js';
import { snapMove, snapValue } from './snap.js';
import { physicalGeometry } from './profiles.js';
import { drawGauge, aspectOf, controlAt } from './catalog.js';
import { drawDevice, drawBody } from './hardware-draw.js';
import { cornerRadii, framePath, enclosureCorners } from './enclosure.js';

const HANDLE = 9;           // handle size, CSS px
const SNAP_PX = 7;          // how close (CSS px) counts as aiming at a snap line
export const ENGRAVE_INK = '#e9e3cf';
const CUT_INK = '#ff5a5a';

export class PanelView {
  // app: { layout(), selection (Set), profiles(), state(), tool(), options(), begin(), end(), select(ids, add),
  //        status(text), created(item), dropGauge(type, x, y) }
  constructor(canvas, app) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.app = app;
    this.scale = 1; this.ox = 0; this.oy = 0;
    this.drag = null;
    this.guides = []; this.spacing = [];
    this.marquee = null;
    this.dirty = true;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    canvas.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    canvas.addEventListener('drop', (e) => {
      e.preventDefault();
      const device = e.dataTransfer.getData('application/x-avioweave-device');
      if (device) { this.app.dropDevice(device, ...this.toPanel(e)); return; }
      const type = e.dataTransfer.getData('application/x-avioweave-gauge') || e.dataTransfer.getData('text/plain');
      if (type) this.app.dropGauge(type, ...this.toPanel(e));
    });
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.cssW = Math.max(50, box.width); this.cssH = Math.max(50, box.height);
    this.canvas.width = Math.round(this.cssW * dpr); this.canvas.height = Math.round(this.cssH * dpr);
    this.canvas.style.width = `${this.cssW}px`; this.canvas.style.height = `${this.cssH}px`;
    this.dpr = dpr;
    this.render();
  }

  fit() {
    const { width: W, height: H } = this.app.layout().panel;
    const pad = 28;
    this.scale = Math.max(0.05, Math.min((this.cssW - 2 * pad) / W, (this.cssH - 2 * pad) / H));
    this.ox = (this.cssW - W * this.scale) / 2;
    this.oy = (this.cssH - H * this.scale) / 2;
  }

  toPanel(e) {
    const r = this.canvas.getBoundingClientRect();
    return [(e.clientX - r.left - this.ox) / this.scale, (e.clientY - r.top - this.oy) / this.scale];
  }

  // CSS px position of a panel point (used by the browser test to aim the mouse)
  toScreen(x, y) {
    const r = this.canvas.getBoundingClientRect();
    return [r.left + this.ox + x * this.scale, r.top + this.oy + y * this.scale];
  }

  // ---------- drawing ----------

  render() {
    const ctx = this.ctx, L = this.app.layout(), s = this.scale;
    this.fit();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.save();
    ctx.translate(this.ox, this.oy);
    drawPanel(ctx, L, s, { state: this.app.state(), profiles: this.app.profiles(), devices: this.app.devices?.(), grid: true, cutLines: this.app.options().cutLines });
    this.drawBodies(ctx, L, s);
    this.drawOverlay(ctx, L, s);
    this.drawCornerHandles(ctx, L, s);
    this.drawSelection(ctx, L, s);
    this.drawGuides(ctx, s);
    if (this.marquee) {
      const m = this.marquee;
      ctx.fillStyle = 'rgba(90,170,255,0.12)'; ctx.strokeStyle = '#5aaaff'; ctx.lineWidth = 1;
      ctx.fillRect(m.x * s, m.y * s, m.w * s, m.h * s);
      ctx.strokeRect(m.x * s + 0.5, m.y * s + 0.5, m.w * s, m.h * s);
    }
    if (this.drag?.kind === 'create' && this.drag.preview) {
      ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = '#5aaaff'; ctx.lineWidth = 1.5;
      const p = this.drag.preview;
      if (p.kind === 'line') { ctx.beginPath(); ctx.moveTo(p.x1 * s, p.y1 * s); ctx.lineTo(p.x2 * s, p.y2 * s); ctx.stroke(); }
      else ctx.strokeRect(p.x * s, p.y * s, p.w * s, p.h * s);
      ctx.restore();
    }
    ctx.restore();
  }

  drawSelection(ctx, L, s) {
    const sel = L.items.filter((it) => this.app.selection.has(it.id));
    if (!sel.length) return;
    ctx.save();
    // a selected device shows the room its body needs behind the panel
    for (const it of sel) {
      const k = it.kind === 'device' && this.app.keepoutOf?.(it);
      if (!k) continue;
      ctx.fillStyle = 'rgba(150,170,200,0.10)'; ctx.strokeStyle = 'rgba(170,190,220,0.7)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      ctx.fillRect(k.x * s, k.y * s, k.w * s, k.h * s); ctx.strokeRect(k.x * s + 0.5, k.y * s + 0.5, k.w * s, k.h * s);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#5aaaff'; ctx.lineWidth = 1.5;
    for (const it of sel) {
      if (it.kind === 'line') continue;
      const b = bbox(it);
      ctx.strokeRect(b.x * s - 2, b.y * s - 2, b.w * s + 4, b.h * s + 4);
    }
    if (sel.length > 1) {
      const u = unionBox(sel);
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(u.x * s - 6, u.y * s - 6, u.w * s + 12, u.h * s + 12);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#ffffff';
    for (const h of this.handles(sel)) {
      ctx.fillRect(h.x - HANDLE / 2, h.y - HANDLE / 2, HANDLE, HANDLE);
      ctx.strokeRect(h.x - HANDLE / 2 + 0.5, h.y - HANDLE / 2 + 0.5, HANDLE - 1, HANDLE - 1);
    }
    ctx.restore();
  }

  // Tile seams (blue dashes, drag to move) and minimum-web warnings (red lines between the spots too close).
  drawOverlay(ctx, L, s) {
    const o = this.app.overlay?.();
    if (!o) return;
    ctx.save();
    if (o.showTiles) {
      ctx.lineWidth = 1.5;
      for (const [axis, list] of [['x', L.tiling.seamsX], ['y', L.tiling.seamsY]]) {
        list.forEach((v, i) => {
          const hot = this.drag?.kind === 'seam' && this.drag.axis === axis && this.drag.i === i;
          ctx.strokeStyle = hot ? '#9fd0ff' : '#4ea1ff'; ctx.setLineDash([8, 5]);
          ctx.beginPath();
          if (axis === 'x') { ctx.moveTo(v * s + 0.5, -10); ctx.lineTo(v * s + 0.5, L.panel.height * s + 10); }
          else { ctx.moveTo(-10, v * s + 0.5); ctx.lineTo(L.panel.width * s + 10, v * s + 0.5); }
          ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = ctx.strokeStyle;          // a grip at each end of the seam
          const [gx, gy] = axis === 'x' ? [v * s, -14] : [-14, v * s];
          ctx.beginPath(); ctx.arc(gx, gy, 5, 0, 2 * Math.PI); ctx.fill();
          const [hx, hy] = axis === 'x' ? [v * s, L.panel.height * s + 14] : [L.panel.width * s + 14, v * s];
          ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 2 * Math.PI); ctx.fill();
        });
      }
      // each tile's feed arrow: which way it goes into the laser (blue = as drawn, amber = turned, red = too big)
      for (const t of o.tiles || []) {
        // in the tile's lower-right corner, where seams leave a lane and devices rarely sit
        const len = Math.max(6, Math.min(13, t.cell.w * s * 0.12, t.cell.h * s * 0.12));
        const cx = (t.cell.x + t.cell.w) * s - len - 12, cy = (t.cell.y + t.cell.h) * s - len - 12;
        ctx.save();
        ctx.translate(cx, cy);
        if (t.fit === 'turned') ctx.rotate(Math.PI / 2);
        ctx.strokeStyle = ctx.fillStyle = !t.fit ? '#ff4040' : t.fit === 'turned' ? '#ffb547' : '#7fbfff';
        ctx.globalAlpha = 0.9; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(0, len); ctx.stroke();
        for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, sg * (len + 5)); ctx.lineTo(-5, sg * (len - 3)); ctx.lineTo(5, sg * (len - 3)); ctx.closePath(); ctx.fill(); }
        if (t.locked) { ctx.beginPath(); ctx.arc(0, 0, 5, 0, 2 * Math.PI); ctx.lineWidth = 2; ctx.stroke(); }
        if (!t.fit) { ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke(); }
        ctx.restore();
      }
    }
    ctx.strokeStyle = '#ff3030'; ctx.fillStyle = '#ff3030'; ctx.lineWidth = 2; ctx.setLineDash([]);
    for (const w of o.warnings) {
      if (!w.line) continue;
      const [x1, y1, x2, y2] = w.line;
      if (w.kind === 'overlap') { ctx.fillStyle = 'rgba(255,48,48,0.25)'; ctx.fillRect(x1 * s, y1 * s, (x2 - x1) * s, (y2 - y1) * s); ctx.fillStyle = '#ff3030'; continue; }
      ctx.beginPath(); ctx.moveTo(x1 * s, y1 * s); ctx.lineTo(x2 * s, y2 * s); ctx.stroke();
      for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(x * s, y * s, 3, 0, 2 * Math.PI); ctx.fill(); }
    }
    ctx.restore();
  }

  // The body layer: slide-in devices' whole front view (see-through), keep-outs when asked, and collisions in red.
  drawBodies(ctx, L, s) {
    const issues = this.app.issues?.() || [];
    const hit = new Set(issues.filter((q) => q.level === 'error').flatMap((q) => q.ids));
    const devs = this.app.devices?.();
    if (this.app.options().bodies !== false) {
      for (const it of L.items) if (it.kind === 'device') drawBody(ctx, it, devs?.byId[it.device], s, { colliding: hit.has(it.id), web: L.machine?.web });
      if (this.app.options().keepouts) {
        ctx.save(); ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
        for (const it of L.items) {
          if (it.kind !== 'device' || devs?.byId[it.device]?.kind === 'slide-in') continue;
          const k = this.app.keepoutOf?.(it);
          if (!k) continue;
          ctx.strokeStyle = hit.has(it.id) ? '#ff4040' : 'rgba(170,190,220,0.55)';
          ctx.strokeRect(k.x * s + 0.5, k.y * s + 0.5, k.w * s, k.h * s);
        }
        ctx.restore();
      }
    }
    ctx.save();
    for (const q of issues) {
      if (q.level !== 'error' || !q.rect) continue;
      const r = q.rect;
      ctx.fillStyle = 'rgba(255,40,40,0.35)'; ctx.strokeStyle = '#ff2a2a'; ctx.lineWidth = 2;
      ctx.fillRect(r.x * s, r.y * s, r.w * s, r.h * s); ctx.strokeRect(r.x * s + 1, r.y * s + 1, r.w * s - 2, r.h * s - 2);
      // cross it out so it reads as "not allowed" even in grey-scale
      ctx.beginPath(); ctx.moveTo(r.x * s, r.y * s); ctx.lineTo((r.x + r.w) * s, (r.y + r.h) * s); ctx.moveTo((r.x + r.w) * s, r.y * s); ctx.lineTo(r.x * s, (r.y + r.h) * s); ctx.stroke();
    }
    ctx.restore();
  }

  // Round handles on the enclosure's corners: drag one in to round the corner, out to square it.
  cornerHandleSpots(L) {
    if (!L.enclosure?.enabled || !this.app.cornerHandles?.()) return [];
    const W = L.panel.width, H = L.panel.height, C = enclosureCorners(L);
    const corners = [[0, 0, 1, 1], [W, 0, -1, 1], [W, H, -1, -1], [0, H, 1, -1]];
    return C.map((c, i) => {
      if (!c.exists) return null;
      const [x, y, dx, dy] = corners[i];
      const d = c.r * (1 - Math.SQRT1_2) + 10 / this.scale * Math.SQRT1_2;   // the arc's middle, nudged in a little
      return { i, x: x + dx * d, y: y + dy * d, corner: [x, y], dir: [dx, dy], r: c.r, style: c.style };
    }).filter(Boolean);
  }

  drawCornerHandles(ctx, L, s) {
    for (const h of this.cornerHandleSpots(L)) {
      const hot = this.drag?.kind === 'corner' && this.drag.i === h.i;
      ctx.save();
      ctx.fillStyle = hot ? '#ffd28a' : '#c98a2e'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(h.x * s, h.y * s, 6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  cornerAt(x, y) {
    const L = this.app.layout(), tol = 9 / this.scale;
    return this.cornerHandleSpots(L).find((h) => Math.hypot(h.x - x, h.y - y) <= tol) || null;
  }

  // The seam under a panel point (CSS px tolerance), or null: { axis, i }
  seamAt(x, y) {
    const o = this.app.overlay?.();
    if (!o?.showTiles) return null;
    const L = this.app.layout(), tol = 6 / this.scale;
    for (const [axis, list] of [['x', L.tiling.seamsX], ['y', L.tiling.seamsY]]) {
      for (let i = 0; i < list.length; i++) {
        const v = list[i], along = axis === 'x' ? y : x, across = axis === 'x' ? x : y, max = axis === 'x' ? L.panel.height : L.panel.width;
        if (Math.abs(across - v) <= tol && along >= -20 / this.scale && along <= max + 20 / this.scale) {
          // only grab a seam inside the panel where no item is under the pointer (items win), or at its grips
          if (along < 0 || along > max || !hitTest(L, x, y, 0)) return { axis, i };
        }
      }
    }
    return null;
  }

  drawGuides(ctx, s) {
    ctx.save();
    ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    for (const g of this.guides) {
      ctx.beginPath();
      if (g.axis === 'x') { ctx.moveTo(g.at * s + 0.5, g.from * s - 8); ctx.lineTo(g.at * s + 0.5, g.to * s + 8); }
      else { ctx.moveTo(g.from * s - 8, g.at * s + 0.5); ctx.lineTo(g.to * s + 8, g.at * s + 0.5); }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = '#3fe0ff'; ctx.lineWidth = 1.5;
    for (const sp of this.spacing) {
      for (const [a, b] of sp.gaps) {
        ctx.beginPath();
        if (sp.axis === 'x') {
          const y = sp.at * s;
          ctx.moveTo(a * s, y); ctx.lineTo(b * s, y);
          ctx.moveTo(a * s, y - 5); ctx.lineTo(a * s, y + 5); ctx.moveTo(b * s, y - 5); ctx.lineTo(b * s, y + 5);
        } else {
          const x = sp.at * s;
          ctx.moveTo(x, a * s); ctx.lineTo(x, b * s);
          ctx.moveTo(x - 5, a * s); ctx.lineTo(x + 5, a * s); ctx.moveTo(x - 5, b * s); ctx.lineTo(x + 5, b * s);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Resize handles (panel-relative CSS px) for a single selected item.
  handles(sel) {
    if (sel.length !== 1) return [];
    const it = sel[0], s = this.scale;
    if (it.kind === 'line') return [{ id: 'p1', x: it.x1 * s, y: it.y1 * s }, { id: 'p2', x: it.x2 * s, y: it.y2 * s }];
    if (it.kind === 'gauge' && it.profile) return [];           // a physical gauge's size comes from its profile
    if (it.kind === 'device') return [];                         // a device is its real size
    const b = bbox(it), x0 = b.x * s - 2, y0 = b.y * s - 2, x1 = (b.x + b.w) * s + 2, y1 = (b.y + b.h) * s + 2;
    const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    const all = [
      { id: 'nw', x: x0, y: y0 }, { id: 'n', x: xm, y: y0 }, { id: 'ne', x: x1, y: y0 }, { id: 'e', x: x1, y: ym },
      { id: 'se', x: x1, y: y1 }, { id: 's', x: xm, y: y1 }, { id: 'sw', x: x0, y: y1 }, { id: 'w', x: x0, y: ym },
    ];
    return it.kind === 'gauge' ? all.filter((h) => h.id.length === 2) : all;   // gauges keep their shape: corners only
  }

  // ---------- gestures ----------

  down(e) {
    if (e.button !== 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    const L = this.app.layout();
    const [x, y] = this.toPanel(e);
    const tool = this.app.tool();
    if (tool !== 'select') {
      const p = this.snapPoint(x, y, e);
      this.drag = { kind: 'create', tool, x0: p[0], y0: p[1], preview: null };
      return;
    }
    // Demo run: a click on a knob, button or switch works it instead of selecting (see controlUnder)
    const ctl = this.controlUnder(x, y);
    if (ctl) { this.app.operate(ctl.item, ctl.hit.control, { delta: ctl.hit.delta, big: e.shiftKey, kind: 'click' }); return; }
    const corner = this.cornerAt(x, y);
    if (corner) { this.app.begin(); this.drag = { kind: 'corner', ...corner }; this.render(); return; }
    const seam = this.seamAt(x, y);
    if (seam) { this.app.begin(); this.drag = { kind: 'seam', ...seam }; this.render(); return; }
    const sel = L.items.filter((it) => this.app.selection.has(it.id));
    const px = x * this.scale, py = y * this.scale;
    const h = this.handles(sel).find((q) => Math.abs(q.x - px) <= HANDLE && Math.abs(q.y - py) <= HANDLE);
    if (h) {
      this.app.begin();
      this.drag = { kind: 'resize', handle: h.id, item: sel[0], start: JSON.parse(JSON.stringify(sel[0])), x0: x, y0: y };
      return;
    }
    const hit = hitTest(L, x, y, 6 / this.scale);
    if (hit) {
      if (e.shiftKey || e.ctrlKey || e.metaKey) { this.app.select([hit.id], 'toggle'); this.render(); return; }
      if (!this.app.selection.has(hit.id)) this.app.select([hit.id]);
      const moving = L.items.filter((it) => this.app.selection.has(it.id));
      this.app.begin();
      this.drag = { kind: 'move', x0: x, y0: y, items: moving, starts: moving.map((it) => JSON.parse(JSON.stringify(it))), box0: unionBox(moving), moved: false };
      this.render();
      return;
    }
    if (!e.shiftKey) this.app.select([]);
    this.drag = { kind: 'marquee', x0: x, y0: y, add: e.shiftKey };
    this.render();
  }

  snapOpts(e, exclude) {
    const L = this.app.layout();
    const o = this.app.options();
    return {
      others: [...L.items.filter((it) => !exclude.has(it.id)).map(bbox), ...(this.drag?.items?.some((it) => it.kind === 'device' || it.profile) ? this.app.snapExtras?.(exclude) || [] : [])],
      panel: L.panel,
      grid: { snap: L.grid.snap && !e.altKey, pitch: L.grid.pitch },
      objects: o.snapObjects && !e.altKey,
      threshold: SNAP_PX / this.scale,
    };
  }

  snapPoint(x, y, e) {
    const L = this.app.layout();
    const grid = { snap: L.grid.snap && !e.altKey, pitch: L.grid.pitch };
    return [snapValue(x, { grid }).value, snapValue(y, { grid }).value];
  }

  // The knob, button or switch of a gauge under a panel point (mm), or null. Only while controls are live
  // (Demo run); otherwise every click selects and drags. Undoes the item's turn, then asks the library which
  // control is at that spot of the gauge's own box.
  controlUnder(x, y) {
    if (!this.app.controlsLive()) return null;
    const L = this.app.layout();
    for (let i = L.items.length - 1; i >= 0; i--) {
      const it = L.items[i];
      if (it.kind !== 'gauge' || x < it.x || y < it.y || x > it.x + it.w || y > it.y + it.h) continue;
      const t = ((it.rot || 0) * Math.PI) / 180;
      const dx = x - (it.x + it.w / 2), dy = y - (it.y + it.h / 2);
      const odd = (it.rot || 0) % 180 !== 0;
      const iw = odd ? it.h : it.w, ih = odd ? it.w : it.h;
      const lx = dx * Math.cos(t) + dy * Math.sin(t), ly = -dx * Math.sin(t) + dy * Math.cos(t);
      const hit = controlAt(it.type, iw, ih, lx + iw / 2, ly + ih / 2, it.options || {});
      return hit ? { item: it, hit } : null;            // the topmost gauge under the point decides
    }
    return null;
  }

  wheel(e) {
    const ctl = this.controlUnder(...this.toPanel(e));
    if (!ctl) return;
    e.preventDefault();
    this.app.operate(ctl.item, ctl.hit.control, { delta: e.deltaY < 0 ? 1 : -1, big: e.shiftKey, kind: 'wheel' });
  }

  move(e) {
    const d = this.drag;
    if (!d) {
      const ctl = this.app.tool() === 'select' ? this.controlUnder(...this.toPanel(e)) : null;
      const [px, py] = this.toPanel(e);
      const corner = !ctl && this.app.tool() === 'select' ? this.cornerAt(px, py) : null;
      const seam = !ctl && !corner && this.app.tool() === 'select' ? this.seamAt(px, py) : null;
      const label = ctl ? `${ctl.hit.control.label || ctl.hit.control.id}: click or scroll` : corner ? `Frame corner: drag in to round it (now ${corner.style === 'round' ? `${corner.r} mm` : 'square'})` : seam ? 'Tile seam: drag to move it' : '';
      if (this.canvas.title !== label) this.canvas.title = label;
      this.canvas.style.cursor = ctl ? 'pointer' : corner ? 'nwse-resize' : seam ? (seam.axis === 'x' ? 'ew-resize' : 'ns-resize') : this.app.tool() === 'select' ? 'default' : 'crosshair';
      return;
    }
    const [x, y] = this.toPanel(e);
    if (d.kind === 'move') {
      if (!d.moved && Math.hypot((x - d.x0) * this.scale, (y - d.y0) * this.scale) < 3) return;
      d.moved = true;
      const exclude = new Set(d.items.map((it) => it.id));
      const proposed = { ...d.box0, x: d.box0.x + (x - d.x0), y: d.box0.y + (y - d.y0) };
      const snap = snapMove(proposed, this.snapOpts(e, exclude));
      const dx = snap.x - d.box0.x, dy = snap.y - d.box0.y;
      d.items.forEach((it, i) => { Object.assign(it, JSON.parse(JSON.stringify(d.starts[i]))); moveItem(it, dx, dy); });
      this.app.constrain?.(d.items);
      this.guides = snap.guides; this.spacing = snap.spacing;
      this.app.changedLive();
    } else if (d.kind === 'resize') {
      this.resizeTo(d, x, y, e);
      this.app.changedLive();
    } else if (d.kind === 'corner') {
      // distance in from the corner along its diagonal -> radius (the arc's middle sits r (1 - 1/sqrt 2) in)
      const L = this.app.layout();
      const along = ((x - d.corner[0]) * d.dir[0] + (y - d.corner[1]) * d.dir[1]) * Math.SQRT1_2;
      const r = Math.max(0, along - 10 / this.scale * Math.SQRT1_2) / (1 - Math.SQRT1_2);
      const max = Math.min(L.panel.width, L.panel.height) / 2 - 5;
      const rr = Math.round(Math.min(max, r));
      L.enclosure.corners[d.i] = rr >= 4 ? { style: 'round', r: rr } : { style: 'hard', r: 0 };
      this.app.changedLive();
    } else if (d.kind === 'seam') {
      const L = this.app.layout();
      const max = d.axis === 'x' ? L.panel.width : L.panel.height;
      const v = Math.round(Math.max(20, Math.min(max - 20, d.axis === 'x' ? x : y)) * 2) / 2;
      L.tiling[d.axis === 'x' ? 'seamsX' : 'seamsY'][d.i] = v;
      this.app.changedLive();
    } else if (d.kind === 'marquee') {
      this.marquee = { x: Math.min(d.x0, x), y: Math.min(d.y0, y), w: Math.abs(x - d.x0), h: Math.abs(y - d.y0) };
    } else if (d.kind === 'create') {
      const p = this.snapPoint(x, y, e);
      if (d.tool === 'line') d.preview = { kind: 'line', x1: d.x0, y1: d.y0, x2: p[0], y2: p[1] };
      else d.preview = { x: Math.min(d.x0, p[0]), y: Math.min(d.y0, p[1]), w: Math.abs(p[0] - d.x0), h: Math.abs(p[1] - d.y0) };
    }
    this.render();
  }

  resizeTo(d, x, y, e) {
    const it = d.item, st = d.start;
    const exclude = new Set([it.id]);
    const opts = this.snapOpts(e, exclude);
    const targetsX = [], targetsY = [];
    if (opts.objects) for (const o of opts.others) { targetsX.push(o.x, o.x + o.w / 2, o.x + o.w); targetsY.push(o.y, o.y + o.h / 2, o.y + o.h); }
    const sx = (v) => snapValue(v, { targets: targetsX, grid: opts.grid, threshold: opts.threshold }).value;
    const sy = (v) => snapValue(v, { targets: targetsY, grid: opts.grid, threshold: opts.threshold }).value;
    if (it.kind === 'line') {
      const [px, py] = [sx(x), sy(y)];
      if (d.handle === 'p1') { it.x1 = px; it.y1 = py; } else { it.x2 = px; it.y2 = py; }
      return;
    }
    let { x: bx, y: by, w: bw, h: bh } = st;
    let r = bx + bw, b = by + bh;
    if (d.handle.includes('w')) bx = sx(x);
    if (d.handle.includes('e')) r = sx(x);
    if (d.handle.includes('n')) by = sy(y);
    if (d.handle.includes('s')) b = sy(y);
    const min = 2;
    if (r - bx < min) { if (d.handle.includes('w')) bx = r - min; else r = bx + min; }
    if (b - by < min) { if (d.handle.includes('n')) by = b - min; else b = by + min; }
    if (it.kind === 'gauge') {                    // keep the gauge's shape, anchored at the opposite corner
      let a = aspectOf(it.type, it.options);
      if ((it.rot || 0) % 180) a = 1 / a;
      const w = Math.max(r - bx, (b - by) * a), h = w / a;
      if (d.handle.includes('w')) bx = r - w; else r = bx + w;
      if (d.handle.includes('n')) by = b - h; else b = by + h;
    }
    setBox(it, { x: bx, y: by, w: r - bx, h: b - by });
  }

  up(e, cancelled = false) {
    const d = this.drag;
    this.drag = null;
    this.guides = []; this.spacing = [];
    if (!d) return;
    const [x, y] = this.toPanel(e);
    if (d.kind === 'move' || d.kind === 'resize' || d.kind === 'seam' || d.kind === 'corner') {
      if (cancelled) { this.app.undoGesture(); } else this.app.end();
    } else if (d.kind === 'marquee') {
      if (this.marquee && (this.marquee.w > 0.5 || this.marquee.h > 0.5)) {
        const ids = itemsInRect(this.app.layout(), this.marquee).map((it) => it.id);
        this.app.select(ids, d.add ? 'add' : 'replace');
      }
      this.marquee = null;
    } else if (d.kind === 'create' && !cancelled) {
      const p = this.snapPoint(x, y, e);
      this.app.createAt(d.tool, d.x0, d.y0, p[0], p[1]);
    }
    this.render();
  }
}

// Draw a whole panel at `s` CSS px per mm into ctx (already translated to the panel's top-left corner).
// Used by the view and by the picture exports. opts: { state, profiles, grid, cutLines }
export function drawPanel(ctx, L, s, { state = {}, profiles, devices, grid = false, cutLines = false } = {}) {
  const W = L.panel.width * s, H = L.panel.height * s, R = (L.panel.radius || 0) * s;
  ctx.save();
  void R;
  drawFrame(ctx, L, s, L.machine?.thickness);
  ctx.fillStyle = L.panel.color || '#20252b';
  panelPath(ctx, L, s); ctx.fill();
  ctx.strokeStyle = '#59616a'; ctx.lineWidth = 1; ctx.stroke();
  if (grid && L.grid.show && L.grid.pitch > 0) {
    let step = L.grid.pitch;
    while (step * s < 8) step *= 2;
    ctx.save(); panelPath(ctx, L, s); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = step; gx < L.panel.width; gx += step) { ctx.moveTo(Math.round(gx * s) + 0.5, 0); ctx.lineTo(Math.round(gx * s) + 0.5, H); }
    for (let gy = step; gy < L.panel.height; gy += step) { ctx.moveTo(0, Math.round(gy * s) + 0.5); ctx.lineTo(W, Math.round(gy * s) + 0.5); }
    ctx.stroke(); ctx.restore();
  }
  for (const it of L.items) {
    if (it.kind === 'gauge') {
      const odd = (it.rot || 0) % 180 !== 0;
      const iw = (odd ? it.h : it.w) * s, ih = (odd ? it.w : it.h) * s;
      const [cx, cy] = center(it);
      ctx.save();
      ctx.translate(cx * s, cy * s);
      ctx.rotate(((it.rot || 0) * Math.PI) / 180);
      ctx.translate(-iw / 2, -ih / 2);
      drawGauge(ctx, iw, ih, it.type, state, it.options || {});
      ctx.restore();
      const p = it.profile && profiles?.byId[it.profile];
      if (cutLines && p) {
        const g = physicalGeometry(it, p);
        ctx.save();
        ctx.strokeStyle = CUT_INK; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.strokeRect(g.bezel.x * s + 0.5, g.bezel.y * s + 0.5, g.bezel.w * s - 1, g.bezel.h * s - 1);
        ctx.setLineDash([]);
        for (const h of g.holes) { ctx.beginPath(); ctx.arc(h.cx * s, h.cy * s, Math.max(1.5, h.r * s), 0, 2 * Math.PI); ctx.stroke(); }
        ctx.restore();
      }
    } else if (it.kind === 'device') {
      drawDevice(ctx, it, devices?.byId[it.device], s, { cutLines, panelColor: L.panel.color || '#20252b', web: L.machine?.web });
    } else if (it.kind === 'text') {
      ctx.save();
      const [cx, cy] = center(it);
      ctx.translate(cx * s, cy * s);
      ctx.rotate(((it.rot || 0) * Math.PI) / 180);
      const odd = (it.rot || 0) % 180 !== 0;
      const iw = (odd ? it.h : it.w) * s;
      ctx.fillStyle = ENGRAVE_INK;
      ctx.font = `${Math.max(1, it.size * s)}px ${it.font || 'sans-serif'}`;
      ctx.textAlign = it.align === 'left' ? 'left' : it.align === 'right' ? 'right' : 'center';
      ctx.textBaseline = 'middle';
      const ax = it.align === 'left' ? -iw / 2 : it.align === 'right' ? iw / 2 : 0;
      ctx.fillText(it.text, ax, 0);
      ctx.restore();
    } else if (it.kind === 'line') {
      ctx.save();
      ctx.strokeStyle = ENGRAVE_INK; ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, it.width * s);
      ctx.beginPath(); ctx.moveTo(it.x1 * s, it.y1 * s); ctx.lineTo(it.x2 * s, it.y2 * s); ctx.stroke();
      ctx.restore();
    } else if (it.kind === 'rect') {
      ctx.save();
      if (it.layer === 'cut') { ctx.strokeStyle = CUT_INK; ctx.lineWidth = 1.2; ctx.setLineDash([5, 3]); }
      else { ctx.strokeStyle = ENGRAVE_INK; ctx.lineWidth = Math.max(1, it.width * s); }
      roundRect(ctx, it.x * s, it.y * s, it.w * s, it.h * s, (it.radius || 0) * s);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

export // The panel's outline at s px per mm: a rectangle with each corner's own radius (the enclosure's corners).
function panelPath(ctx, L, s) {
  const W = L.panel.width * s, H = L.panel.height * s;
  const [a, b, c, d] = cornerRadii(L).map((r) => Math.max(0, Math.min(r * s, W / 2, H / 2)));
  ctx.beginPath();
  ctx.moveTo(a, 0); ctx.lineTo(W - b, 0); if (b) ctx.arcTo(W, 0, W, b, b);
  ctx.lineTo(W, H - c); if (c) ctx.arcTo(W, H, W - c, H, c);
  ctx.lineTo(d, H); if (d) ctx.arcTo(0, H, 0, H - d, d);
  ctx.lineTo(0, a); if (a) ctx.arcTo(0, 0, a, 0, a);
  ctx.closePath();
}

// The enclosure's frame seen from the front: walls round the panel (drawn at least 4 px thick so they show), and
// on each kerf-bent corner its slit rows as short orange ticks across the wall: the living hinge.
export function drawFrame(ctx, L, s, thickness = 3.175) {
  if (!L.enclosure?.enabled) return;
  const path = framePath(L, thickness);
  const wpx = Math.max(4, thickness * s);
  ctx.save();
  ctx.lineCap = 'butt';
  for (const g of path) {
    if (g.type === 'line') {
      ctx.strokeStyle = '#8b7a52'; ctx.lineWidth = wpx;
      ctx.beginPath(); ctx.moveTo(g.from[0] * s, g.from[1] * s); ctx.lineTo(g.to[0] * s, g.to[1] * s); ctx.stroke();
    } else if (g.type === 'arc') {
      ctx.strokeStyle = L.enclosure.curve === 'ribs' ? '#a08a5a' : '#c98a2e'; ctx.lineWidth = L.enclosure.curve === 'ribs' ? wpx * 2.2 : wpx;
      ctx.beginPath(); ctx.arc(g.c[0] * s, g.c[1] * s, g.r * s, g.a0, g.a1); ctx.stroke();
      if (L.enclosure.curve !== 'ribs') {
        // the hinge: one tick per slit row (every other row drawn when they crowd)
        const pitch = Math.max(1.5, Math.min(2 * thickness, g.r / 30));
        const rows = Math.ceil(g.len / pitch);
        const every = Math.max(1, Math.ceil(3 / (pitch * s)));
        ctx.strokeStyle = '#2a1a05'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= rows; i += every) {
          const a = g.a0 + ((g.a1 - g.a0) * i) / rows, cs = Math.cos(a), sn = Math.sin(a);
          ctx.moveTo((g.c[0] + cs * (g.r - wpx / s / 2)) * s, (g.c[1] + sn * (g.r - wpx / s / 2)) * s);
          ctx.lineTo((g.c[0] + cs * (g.r + wpx / s / 2)) * s, (g.c[1] + sn * (g.r + wpx / s / 2)) * s);
        }
        ctx.stroke();
      }
    } else if (g.kind === 'hard') {
      // a finger joint: a small square at the corner
      const W = L.panel.width, H = L.panel.height, t = thickness;
      const at = [[-t, -t], [W, -t], [W, H], [-t, H]][g.corner];
      ctx.fillStyle = '#6e603f'; ctx.fillRect(at[0] * s - (wpx - t * s) / 2, at[1] * s - (wpx - t * s) / 2, Math.max(wpx, t * s), Math.max(wpx, t * s));
    }
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

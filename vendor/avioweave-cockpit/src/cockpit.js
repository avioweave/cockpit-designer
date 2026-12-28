// cockpit.js - puts a dashboard on a web page: one <canvas> per gauge, laid out from a config.
//
//   const cockpit = mount(document.querySelector('#panel'), PRESETS['six-pack']);
//   cockpit.update({ airspeed: 95, altitude: 3500 });    // call as often as you like; it draws once per frame
//   cockpit.resize();                                    // after you change the container's size yourself
//   cockpit.setConfig(otherConfig);                      // switch layouts
//   cockpit.destroy();                                   // remove it again

import { normalizeConfig } from './config.js';
import { computeLayout } from './layout.js';
import { DEFAULT_STATE, mergeState } from './state.js';
import { drawGauge, GAUGES } from './gauges/index.js';

const nextFrame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));

export class Cockpit {
  // options: { state: starting values, autoResize: follow the container's width (default true),
  //            pixelRatio: canvas pixels per CSS pixel (default: the screen's, for sharp gauges) }
  constructor(element, config, options = {}) {
    if (!element || typeof element.appendChild !== 'function') throw new TypeError('mount() needs a page element to draw into');
    this.element = element;
    this.options = options;
    this.state = mergeState(DEFAULT_STATE, options.state);
    this.root = element.ownerDocument.createElement('div');
    this.root.className = 'avw-cockpit';
    this.root.style.position = 'relative';
    this.root.style.overflow = 'hidden';
    element.appendChild(this.root);
    this.canvases = [];
    this._pending = false;
    this.setConfig(config);
    if (options.autoResize !== false && typeof ResizeObserver === 'function') {
      // only the width matters (see dashboardSize); ignoring height changes avoids feedback loops
      let lastWidth = element.clientWidth;
      this._observer = new ResizeObserver(() => {
        if (element.clientWidth !== lastWidth) { lastWidth = element.clientWidth; this.resize(); }
      });
      this._observer.observe(element);
    }
  }

  // Switch to another config. Throws a ConfigError (and keeps the old dashboard) if the new one is wrong.
  setConfig(config) {
    const normalized = normalizeConfig(config);
    const layout = computeLayout(normalized, this._room());   // may throw too; nothing has changed yet
    this.config = normalized;
    this._build(layout);
    return this;
  }

  // Merge new values into the state and draw on the next animation frame.
  update(changes) {
    this.state = mergeState(this.state, changes);
    if (!this._pending) {
      this._pending = true;
      nextFrame(() => { this._pending = false; if (this.root) this.render(); });
    }
    return this;
  }

  // Lay out again for the container's current size (also happens by itself when the container's width changes).
  resize() {
    if (!this.root) return this;
    this._build(computeLayout(this.config, this._room()));
    return this;
  }

  // Draw every gauge right now.
  render() {
    const ratio = this._ratio();
    for (const canvas of this.canvases) {
      const ctx = canvas.getContext('2d');
      const item = this.layout.items[Number(canvas.dataset.index)];
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, item.w, item.h);
      drawGauge(ctx, item.w, item.h, item.type, this.state, this.config.gauges[item.index].options);
    }
    return this;
  }

  // Which gauge (index into config.gauges) is under a page point, or -1. Handy for clicks and drags.
  indexAt(clientX, clientY) {
    for (const canvas of this.canvases) {
      const r = canvas.getBoundingClientRect();
      if (clientX >= r.left && clientX < r.right && clientY >= r.top && clientY < r.bottom) return Number(canvas.dataset.index);
    }
    return -1;
  }

  destroy() {
    this._observer?.disconnect();
    this.root?.remove();
    this.root = null;
    this.canvases = [];
  }

  // ---- inside parts

  _room() {
    return { width: this.element.clientWidth };
  }

  _ratio() {
    return this.options.pixelRatio || (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) || 1;
  }

  // (Re)create the canvases for a layout, then draw.
  _build(layout) {
    this.layout = layout;
    const doc = this.element.ownerDocument;
    const ratio = this._ratio();
    Object.assign(this.root.style, {
      width: `${layout.width}px`,
      height: `${layout.height}px`,
      background: this.config.background,
      borderRadius: `${Math.max(4, this.config.padding)}px`,
    });
    this.root.replaceChildren();
    this.canvases = layout.items.map((item) => {
      const canvas = doc.createElement('canvas');
      canvas.className = 'avw-gauge';
      canvas.dataset.index = String(item.index);
      canvas.dataset.type = item.type;
      canvas.title = GAUGES[item.type]?.title || item.type;
      canvas.width = Math.max(1, Math.round(item.w * ratio));     // real pixels: sharp on high-DPI screens
      canvas.height = Math.max(1, Math.round(item.h * ratio));
      Object.assign(canvas.style, {
        position: 'absolute', left: `${item.x}px`, top: `${item.y}px`, width: `${item.w}px`, height: `${item.h}px`,
      });
      this.root.appendChild(canvas);
      return canvas;
    });
    this.render();
  }
}

// The short way: mount(element, config, options) -> Cockpit
export function mount(element, config, options) {
  return new Cockpit(element, config, options);
}

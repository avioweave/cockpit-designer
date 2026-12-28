// picture.js - plain picture exports of the panel as it looks on screen (no grid, no selection, no cut lines):
// a PNG, and an SVG whose panel, text, lines and rectangles are vector shapes with each gauge as an embedded
// picture (the gauges are drawn on a canvas, so they come out as images).

import { drawPanel, ENGRAVE_INK } from './view.js';
import { drawGauge } from './catalog.js';
import { drawDevice } from './hardware-draw.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r3 = (v) => String(Math.round(v * 1000) / 1000);

// px per mm so the longest side stays under maxPx
const pickScale = (L, want, maxPx) => Math.min(want, maxPx / Math.max(L.panel.width, L.panel.height));

export function panelPNG(L, { state, profiles, devices, pxPerMM = 8, maxPx = 6000 } = {}) {
  const s = pickScale(L, pxPerMM, maxPx);
  const c = document.createElement('canvas');
  c.width = Math.ceil(L.panel.width * s); c.height = Math.ceil(L.panel.height * s);
  drawPanel(c.getContext('2d'), L, s, { state, profiles, devices });
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}

export function panelSVG(L, { state, devices, pxPerMM = 8 } = {}) {
  const parts = [];
  const W = L.panel.width, H = L.panel.height;
  parts.push(`<rect x="0" y="0" width="${r3(W)}" height="${r3(H)}" rx="${r3(L.panel.radius || 0)}" fill="${esc(L.panel.color)}" stroke="#59616a" stroke-width="0.3"/>`);
  for (const it of L.items) {
    if (it.kind === 'gauge') {
      const odd = (it.rot || 0) % 180 !== 0;
      const iw = odd ? it.h : it.w, ih = odd ? it.w : it.h;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(iw * pxPerMM)); c.height = Math.max(1, Math.round(ih * pxPerMM));
      drawGauge(c.getContext('2d'), c.width, c.height, it.type, state, it.options || {});
      const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
      const tf = it.rot ? ` transform="rotate(${it.rot} ${r3(cx)} ${r3(cy)})"` : '';
      parts.push(`<image x="${r3(cx - iw / 2)}" y="${r3(cy - ih / 2)}" width="${r3(iw)}" height="${r3(ih)}"${tf} href="${c.toDataURL('image/png')}"/>`);
    } else if (it.kind === 'device') {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(it.w * pxPerMM)); c.height = Math.max(1, Math.round(it.h * pxPerMM));
      drawDevice(c.getContext('2d'), { ...it, x: 0, y: 0 }, devices?.byId[it.device], pxPerMM, {});
      parts.push(`<image x="${r3(it.x)}" y="${r3(it.y)}" width="${r3(it.w)}" height="${r3(it.h)}" href="${c.toDataURL('image/png')}"/>`);
    } else if (it.kind === 'text') {
      const ax = it.align === 'left' ? it.x : it.align === 'right' ? it.x + it.w : it.x + it.w / 2;
      const anchor = it.align === 'left' ? 'start' : it.align === 'right' ? 'end' : 'middle';
      const tf = it.rot ? ` transform="rotate(${it.rot} ${r3(it.x + it.w / 2)} ${r3(it.y + it.h / 2)})"` : '';
      parts.push(`<text x="${r3(ax)}" y="${r3(it.y + it.h / 2)}" font-family="${esc(it.font || 'sans-serif')}" font-size="${r3(it.size)}" text-anchor="${anchor}" dominant-baseline="central" fill="${ENGRAVE_INK}"${tf}>${esc(it.text)}</text>`);
    } else if (it.kind === 'line') {
      parts.push(`<line x1="${r3(it.x1)}" y1="${r3(it.y1)}" x2="${r3(it.x2)}" y2="${r3(it.y2)}" stroke="${ENGRAVE_INK}" stroke-width="${r3(it.width)}" stroke-linecap="round"/>`);
    } else if (it.kind === 'rect') {
      const stroke = it.layer === 'cut' ? '#ff5a5a' : ENGRAVE_INK;
      parts.push(`<rect x="${r3(it.x)}" y="${r3(it.y)}" width="${r3(it.w)}" height="${r3(it.h)}" rx="${r3(it.radius || 0)}" fill="none" stroke="${stroke}" stroke-width="${r3(it.layer === 'cut' ? 0.3 : it.width)}"/>`);
    }
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${r3(W)}mm" height="${r3(H)}mm" viewBox="0 0 ${r3(W)} ${r3(H)}">`,
    `  <title>${esc(L.name)}</title>`,
    ...parts.map((p) => `  ${p}`),
    '</svg>', '',
  ].join('\n');
}

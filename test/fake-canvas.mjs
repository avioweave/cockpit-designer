// fake-canvas.mjs - a pretend 2D canvas context for unit tests: every method exists and is recorded.
// (Same idea as the cockpit library's test helper.) Lets gauges run in Node without a browser.

export function fakeContext() {
  const calls = [];
  const target = {
    calls,
    measureText: (s) => ({ width: String(s).length * 7 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  let depth = 0;
  return new Proxy(target, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === 'depth') return depth;
      return (...args) => {
        if (key === 'save') depth++;
        if (key === 'restore') depth--;
        calls.push({ fn: key, args, fillStyle: t.fillStyle, strokeStyle: t.strokeStyle });
      };
    },
    set(t, key, value) { t[key] = value; return true; },
  });
}

export const textsOf = (ctx) => ctx.calls.filter((c) => c.fn === 'fillText').map((c) => String(c.args[0]));

// presets.js - ready-made dashboard configs. Copy one and change it, or use it as is:
//   mount(element, PRESETS['six-pack'])
// All of them are plain JSON-style objects, exactly what you would write yourself.

export const PRESETS = {
  // The classic "six pack" of a small airplane, in the standard order pilots learn:
  //   airspeed   attitude          altimeter
  //   turn coord heading indicator vertical speed
  'six-pack': {
    name: 'Six pack',
    size: { aspect: '3:2', maxWidth: 960 },
    columns: 3,
    rows: 2,
    gauges: ['airspeed', 'attitude', 'altimeter', 'turn-coordinator', 'heading', 'vertical-speed'],
  },

  // A small trainer panel: the six pack plus engine and fuel gauges on a third row.
  'trainer': {
    name: 'Trainer (six pack + engine)',
    size: { aspect: '4:3', maxWidth: 960 },
    columns: 4,
    rows: 3,
    gauges: [
      'airspeed', 'attitude', 'altimeter', 'clock',
      'turn-coordinator', 'heading', 'vertical-speed', 'tachometer',
      'fuel', 'oil', 'flaps',
    ],
  },

  // Compact: a big attitude indicator in the middle, the rest small around it.
  'compact': {
    name: 'Compact (big attitude)',
    size: { width: 560, height: 420 },
    columns: 4,
    rows: 3,
    gap: 8,
    padding: 8,
    gauges: [
      { type: 'attitude', cell: [2, 1], span: [2, 2] },
      { type: 'airspeed', cell: [1, 1] },
      { type: 'altimeter', cell: [4, 1] },
      { type: 'vertical-speed', cell: [4, 2] },
      { type: 'turn-coordinator', cell: [1, 2] },
      { type: 'heading', cell: [2, 3] },
      { type: 'clock', cell: [3, 3] },
      { type: 'tachometer', cell: [1, 3] },
      { type: 'fuel', cell: [4, 3] },
    ],
  },

  // One gauge, as big as the box. Handy for a phone, or a second screen showing just one instrument.
  'single': {
    name: 'Single gauge',
    size: { width: 420, height: 420 },
    columns: 1,
    rows: 1,
    gauges: ['attitude'],
  },

  // A long, low panel for a wide screen: everything in one row.
  'wide': {
    name: 'Wide panel (one row)',
    size: { aspect: '6:1' },
    columns: 9,
    rows: 1,
    gap: 6,
    padding: 8,
    gauges: ['airspeed', 'attitude', 'altimeter', 'turn-coordinator', 'heading', 'vertical-speed', 'tachometer', 'oil', 'fuel'],
  },
};

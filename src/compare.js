// Comparison Mode helpers: keeps the axes of the two side-by-side plots in step

import Plotly from 'plotly.js-dist-min';

const AXIS_NAME = /^[xy]axis\d*$/;
const RANGE_KEY = /^([xy]axis\d*)\.range(\[[01]\])?$/;

function axisTitle(axis) {
  return axis?.title?.text || '';
}

// Ranges that cover both plots' data, for every axis the two plots share.
// Axes are only linked when their titles match, so plots whose data are in
// different units are never forced onto the same scale.
function sharedRanges(divA, divB, { x, y }) {
  const fa = divA._fullLayout;
  const fb = divB._fullLayout;
  if (!fa || !fb) return {};

  const shared = {};
  Object.keys(fa)
    .filter((key) => AXIS_NAME.test(key) && fb[key])
    .filter((key) => (key.startsWith('x') ? x : y))
    .forEach((key) => {
      const a = fa[key];
      const b = fb[key];
      if (a.type !== b.type || !['linear', 'log'].includes(a.type)) return;
      if (axisTitle(a) !== axisTitle(b)) return;
      if (!Array.isArray(a.range) || !Array.isArray(b.range)) return;

      const lo = Math.min(a.range[0], a.range[1], b.range[0], b.range[1]);
      const hi = Math.max(a.range[0], a.range[1], b.range[0], b.range[1]);
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return;
      shared[`${key}.range`] = [lo, hi];
    });
  return shared;
}

// Puts both plots on common x and/or y ranges, then mirrors zooming and panning
// on those axes from one plot to the other. Double-clicking a plot returns both
// to the common ranges. Listeners are removed when the plots are purged.
export function linkChartAxes(divA, divB, which = { x: true, y: true }) {
  const shared = sharedRanges(divA, divB, which);
  if (Object.keys(shared).length === 0) return Promise.resolve();

  let syncing = false;
  const applyShared = () => {
    syncing = true;
    return Promise.all([Plotly.relayout(divA, shared), Plotly.relayout(divB, shared)]).finally(() => {
      syncing = false;
    });
  };

  const mirror = (src, dst) => {
    src.on('plotly_relayout', (event) => {
      if (syncing || !event) return;

      if (Object.keys(event).some((k) => k.endsWith('autorange'))) {
        applyShared();
        return;
      }

      const update = {};
      Object.entries(event).forEach(([key, value]) => {
        const match = key.match(RANGE_KEY);
        if (match && shared[`${match[1]}.range`]) update[key] = value;
      });
      if (Object.keys(update).length === 0) return;

      syncing = true;
      Plotly.relayout(dst, update).finally(() => {
        syncing = false;
      });
    });
  };

  mirror(divA, divB);
  mirror(divB, divA);
  return applyShared();
}

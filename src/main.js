// Application entry point: manages routing, view state, and specimen rendering

import './style.css';
import Plotly from 'plotly.js-dist-min';
import { buildCatalog } from './catalog.js';
import { isCompactChart, removeTraceControls } from './plot2d.js';
import { renderHomePage } from './home.js';
import { linkChartAxes } from './compare.js';
import {
  availableMeasurements,
  renderMeasurementInto,
  setChartView
} from './specimen-view.js';
import {
  buildSidebar,
  clearActiveSpecimen,
  measurementNoteHtml,
  measurementSourceHtml,
  metadataHtml,
  renderMeasurementNote,
  renderMeasurementTabs,
  renderMetadataBox
} from './ui.js';

const catalog = buildCatalog();

// Every specimen in sidebar order, used for Comparison Mode menus and defaults
const allSpecimens = Object.entries(catalog).flatMap(([mineral, entry]) =>
  Object.entries(entry.specimens).map(([specimen, specData]) => ({
    mineral,
    specimen,
    label: specData.meta.Label || specimen
  }))
);

const state = {
  view: 'home', // 'home' | 'specimen' | 'compare'
  activeMineral: Object.keys(catalog)[0] || '',
  activeSpecimen: '',
  activeMeasurement: '',
  compare: {
    a: null, // { mineral, specimen }
    b: null,
    focus: 'b', // which column a sidebar click fills
    linkX: true, // same x range on both plots (temperature, field, ...)
    linkY: false // magnitudes often differ by orders of magnitude, so off by default
  }
};

// Comparison Mode columns, and a counter that discards out-of-date redraws
const SLOTS = ['a', 'b'];
let compareRenderToken = 0;

if (state.activeMineral) {
  state.activeSpecimen = Object.keys(catalog[state.activeMineral].specimens)[0] || '';
}

initFromHash();
buildSidebar(catalog, state, (mineral, specKey) => {
  if (state.view === 'compare') {
    setCompareSlot(state.compare.focus, { mineral, specimen: specKey });
  } else {
    selectSpecimen(mineral, specKey);
  }
});

document.getElementById('nav-home-btn')?.addEventListener('click', () => {
  closeDrawer();
  showHome();
});

// ---- Phone layout: slide-out mineral menu ---------------------------------
const menuBtn = document.getElementById('nav-menu-btn');

function setDrawerOpen(open) {
  document.body.classList.toggle('drawer-open', open);
  menuBtn?.setAttribute('aria-expanded', String(open));
}

function closeDrawer() {
  setDrawerOpen(false);
}

menuBtn?.addEventListener('click', () => {
  setDrawerOpen(!document.body.classList.contains('drawer-open'));
});
document.getElementById('drawer-backdrop')?.addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawer();
});

// ---- Re-layout plots when the screen size changes -------------------------
// Plotly resizes plots on its own; this re-renders only when a plot crosses
// between the compact (phone) and full layouts, e.g. on rotating a phone.
function crossedCompactBoundary(chartDiv) {
  if (!chartDiv || chartDiv.dataset.view !== 'plot2d') return false;
  return isCompactChart(chartDiv) !== (chartDiv.dataset.compact === 'true');
}

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (window.innerWidth >= 760) closeDrawer();
    if (state.view === 'specimen' && crossedCompactBoundary(document.getElementById('chart'))) {
      renderCurrentView();
    } else if (state.view === 'compare' && compareCharts().some(crossedCompactBoundary)) {
      renderCompareCharts();
    }
  }, 200);
});

// ---- Routing ----------------------------------------------------------------
window.addEventListener('hashchange', () => {
  const before = buildHash();
  initFromHash();
  if (buildHash() !== before) renderFromState();
});

if (state.view === 'compare') {
  showCompare(false);
} else if (state.view === 'home' || !state.activeMineral || !state.activeSpecimen) {
  showHome(false);
} else {
  selectSpecimen(state.activeMineral, state.activeSpecimen, state.activeMeasurement, false);
}

function renderFromState() {
  if (state.view === 'home') showHome(false);
  else if (state.view === 'compare') showCompare(false);
  else selectSpecimen(state.activeMineral, state.activeSpecimen, state.activeMeasurement, false);
}

function specimenRef(mineral, specimen) {
  return mineral && specimen && catalog[mineral]?.specimens[specimen] ? { mineral, specimen } : null;
}

function initFromHash() {
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash || rawHash === 'home') {
    state.view = 'home';
    return;
  }

  const params = new URLSearchParams(rawHash);
  const meas = params.get('meas');

  if (params.get('view') === 'compare') {
    const a = specimenRef(params.get('am'), params.get('as'));
    const b = specimenRef(params.get('bm'), params.get('bs'));
    if (a && b) {
      state.view = 'compare';
      state.compare.a = a;
      state.compare.b = b;
      if (meas) state.activeMeasurement = meas;
    }
    return;
  }

  const m = params.get('mineral');
  const s = params.get('specimen');

  if (m && catalog[m]) {
    state.view = 'specimen';
    state.activeMineral = m;
    state.activeSpecimen = s && catalog[m].specimens[s] ? s : Object.keys(catalog[m].specimens)[0];
    if (meas) {
      state.activeMeasurement = meas;
    }
  }
}

function buildHash() {
  const enc = encodeURIComponent;
  if (state.view === 'home') return '#home';
  if (state.view === 'compare') {
    const { a, b } = state.compare;
    return `#view=compare&am=${enc(a.mineral)}&as=${enc(a.specimen)}&bm=${enc(b.mineral)}&bs=${enc(b.specimen)}&meas=${enc(state.activeMeasurement)}`;
  }
  return `#mineral=${enc(state.activeMineral)}&specimen=${enc(state.activeSpecimen)}&meas=${enc(state.activeMeasurement)}`;
}

function updateHash() {
  const nextHash = buildHash();
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}

// ---- Page chrome ------------------------------------------------------------
function syncSidebarSelection() {
  clearActiveSpecimen();

  const mark = (ref, slot) => {
    if (!ref) return;
    const btn = Array.from(document.querySelectorAll('.subtab-btn')).find(
      (b) => b.dataset.mineral === ref.mineral && b.dataset.specimen === ref.specimen
    );
    if (!btn) return;
    btn.classList.add('active');
    if (slot) btn.dataset.slot = btn.dataset.slot ? `${btn.dataset.slot}+${slot}` : slot;
    btn.closest('.mineral-group')?.classList.add('open');
    btn.closest('.category-group')?.classList.add('open');
  };

  if (state.view === 'specimen') {
    mark({ mineral: state.activeMineral, specimen: state.activeSpecimen });
  } else if (state.view === 'compare') {
    mark(state.compare.a, 'A');
    mark(state.compare.b, 'B');
  }
}

function setLayoutMode(mode) {
  const layout = document.querySelector('.app-layout');
  layout?.classList.toggle('home-mode', mode === 'home');
  layout?.classList.toggle('compare-mode', mode === 'compare');

  const tabsEl = document.getElementById('measurement-tabs');
  if (tabsEl) {
    if (mode === 'home') tabsEl.innerHTML = '';
    tabsEl.style.display = mode === 'home' ? 'none' : '';
  }

  const metaPanel = document.querySelector('.meta-panel');
  if (metaPanel) metaPanel.style.display = mode === 'specimen' ? '' : 'none';

  const chartDiv = document.getElementById('chart');
  if (chartDiv) chartDiv.hidden = mode === 'compare';

  const compareView = document.getElementById('compare-view');
  if (compareView) compareView.hidden = mode !== 'compare';
  if (mode !== 'compare') compareCharts().forEach(clearChart);

  document.getElementById('nav-home-btn')?.classList.toggle('active', mode === 'home');
  document.getElementById('nav-compare-btn')?.classList.toggle('active', mode === 'compare');
}

function clearChart(chartDiv) {
  if (!chartDiv) return;
  removeTraceControls(chartDiv);
  Plotly.purge(chartDiv);
  chartDiv.innerHTML = '';
}

// ---- Home -------------------------------------------------------------------
function showHome(syncHash = true) {
  state.view = 'home';
  if (syncHash) updateHash();

  const chartDiv = document.getElementById('chart');
  if (chartDiv) {
    removeTraceControls(chartDiv);
    Plotly.purge(chartDiv);
    setChartView(chartDiv, 'home');
  }

  clearActiveSpecimen();
  setLayoutMode('home');

  renderHomePage(chartDiv, catalog, () => {
    if (state.activeMineral && state.activeSpecimen) {
      selectSpecimen(state.activeMineral, state.activeSpecimen);
    }
  });
}

// ---- Single specimen --------------------------------------------------------
function selectSpecimen(mineral, specimen, preferredMeas = '', syncHash = true) {
  const changedSpecimen =
    state.view !== 'specimen' || state.activeMineral !== mineral || state.activeSpecimen !== specimen;

  state.view = 'specimen';
  state.activeMineral = mineral;
  state.activeSpecimen = specimen;

  closeDrawer();
  if (changedSpecimen) window.scrollTo({ top: 0 });
  setLayoutMode('specimen');
  syncSidebarSelection();

  const specData = catalog[mineral].specimens[specimen];
  const availableMeasKeys = availableMeasurements(specData);

  if (preferredMeas && availableMeasKeys.includes(preferredMeas)) {
    state.activeMeasurement = preferredMeas;
  } else if (!availableMeasKeys.includes(state.activeMeasurement)) {
    state.activeMeasurement = availableMeasKeys[0] || '';
  }

  if (syncHash) updateHash();
  renderMetadataBox(mineral, specimen, specData.meta);
  renderMeasurementTabs(availableMeasKeys, state.activeMeasurement, (measKey) => {
    state.activeMeasurement = measKey;
    updateHash();
    renderCurrentView();
  });
  renderCurrentView();
}

function renderCurrentView() {
  const chartDiv = document.getElementById('chart');
  if (!chartDiv) return;

  const { activeMineral, activeSpecimen, activeMeasurement } = state;
  const specData = catalog[activeMineral]?.specimens[activeSpecimen];
  renderMeasurementNote(specData?.meta || {}, activeMeasurement);
  renderMeasurementInto(chartDiv, catalog, activeMineral, activeSpecimen, activeMeasurement);
}

// ---- Comparison Mode ----------------------------------------------------------

function compareCharts() {
  return SLOTS.map((slot) => document.getElementById(`compare-chart-${slot}`));
}

function compareColumn(slot) {
  return document.querySelector(`.compare-col[data-slot="${slot}"]`);
}

function sameSpecimen(x, y) {
  return x && y && x.mineral === y.mineral && x.specimen === y.specimen;
}

// Default partner for A: the next specimen of the same mineral, else the next one listed
function defaultPartner(ref) {
  const idx = allSpecimens.findIndex((s) => sameSpecimen(s, ref));
  const sameMineral = allSpecimens.filter((s) => s.mineral === ref.mineral && !sameSpecimen(s, ref));
  const next = sameMineral[0] || allSpecimens[(idx + 1) % allSpecimens.length];
  return next ? { mineral: next.mineral, specimen: next.specimen } : ref;
}

function enterCompare() {
  const a =
    state.view === 'specimen' || !state.compare.a
      ? { mineral: state.activeMineral, specimen: state.activeSpecimen }
      : state.compare.a;
  const b = state.compare.b && !sameSpecimen(state.compare.b, a) ? state.compare.b : defaultPartner(a);

  state.compare.a = a;
  state.compare.b = b;
  state.compare.focus = 'b';
  showCompare();
}

function exitCompare() {
  const { a } = state.compare;
  if (a) selectSpecimen(a.mineral, a.specimen, state.activeMeasurement);
  else showHome();
}

function setCompareSlot(slot, ref) {
  state.compare[slot] = ref;
  state.compare.focus = slot;
  showCompare();
}

function populateCompareSelects() {
  document.querySelectorAll('.compare-select').forEach((select) => {
    if (select.options.length > 0) return;
    let group = null;
    allSpecimens.forEach((s, idx) => {
      if (!group || group.label !== s.mineral) {
        group = document.createElement('optgroup');
        group.label = s.mineral;
        select.appendChild(group);
      }
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = s.label;
      group.appendChild(opt);
    });
  });
}

function showCompare(syncHash = true) {
  const { a, b } = state.compare;
  if (!a || !b) {
    enterCompare();
    return;
  }

  state.view = 'compare';
  closeDrawer();
  setLayoutMode('compare');
  syncSidebarSelection();

  const chartDiv = document.getElementById('chart');
  if (chartDiv) clearChart(chartDiv);

  // Tabs: every measurement either specimen has. Ones only one specimen has are
  // marked, and the other column explains that the data is missing.
  const keysA = availableMeasurements(catalog[a.mineral].specimens[a.specimen]);
  const keysB = availableMeasurements(catalog[b.mineral].specimens[b.specimen]);
  const allKeys = [...keysA, ...keysB.filter((k) => !keysA.includes(k))];
  const partial = new Map();
  allKeys.forEach((k) => {
    if (!keysB.includes(k)) partial.set(k, 'Only available for A');
    else if (!keysA.includes(k)) partial.set(k, 'Only available for B');
  });

  if (!allKeys.includes(state.activeMeasurement)) {
    state.activeMeasurement = allKeys.find((k) => !partial.has(k)) || allKeys[0] || '';
  }

  if (syncHash) updateHash();

  renderMeasurementTabs(
    allKeys,
    state.activeMeasurement,
    (measKey) => {
      state.activeMeasurement = measKey;
      updateHash();
      renderCompareCharts();
    },
    partial
  );

  populateCompareSelects();
  SLOTS.forEach((slot) => {
    const ref = state.compare[slot];
    const col = compareColumn(slot);
    const select = col?.querySelector('.compare-select');
    if (select) select.value = String(allSpecimens.findIndex((s) => sameSpecimen(s, ref)));
    col?.classList.toggle('focused', state.compare.focus === slot);
  });

  const linkX = document.getElementById('compare-link-x');
  const linkY = document.getElementById('compare-link-y');
  if (linkX) linkX.checked = state.compare.linkX;
  if (linkY) linkY.checked = state.compare.linkY;

  renderCompareCharts();
}

function renderCompareCharts() {
  const token = ++compareRenderToken;
  const measKey = state.activeMeasurement;
  const [divA, divB] = compareCharts();

  const drawn = SLOTS.map((slot, i) => {
    const ref = state.compare[slot];
    const specData = catalog[ref.mineral].specimens[ref.specimen];
    const info = compareColumn(slot)?.querySelector('.compare-info');
    if (info) {
      const note = measurementNoteHtml(specData.meta, measKey);
      const source = measurementSourceHtml(specData.meta, measKey);
      info.innerHTML = `
        <div class="sample-meta">${metadataHtml(ref.mineral, ref.specimen, specData.meta)}</div>
        ${note ? `<div class="measurement-note">${note}</div>` : ''}
        ${source ? `<div class="measurement-note source-note">${source}</div>` : ''}
      `;
    }
    return renderMeasurementInto([divA, divB][i], catalog, ref.mineral, ref.specimen, measKey);
  });

  Promise.all(drawn).then(() => {
    const { linkX, linkY } = state.compare;
    if (token !== compareRenderToken || (!linkX && !linkY)) return;
    if (divA.dataset.view === 'plot2d' && divB.dataset.view === 'plot2d') {
      linkChartAxes(divA, divB, { x: linkX, y: linkY });
    }
  });
}

document.getElementById('nav-compare-btn')?.addEventListener('click', () => {
  if (state.view === 'compare') exitCompare();
  else enterCompare();
});
document.getElementById('compare-exit-btn')?.addEventListener('click', exitCompare);
document.getElementById('compare-narrow-exit')?.addEventListener('click', exitCompare);

document.getElementById('compare-swap-btn')?.addEventListener('click', () => {
  const { a, b } = state.compare;
  state.compare.a = b;
  state.compare.b = a;
  showCompare();
});

document.getElementById('compare-link-x')?.addEventListener('change', (e) => {
  state.compare.linkX = e.target.checked;
  renderCompareCharts();
});
document.getElementById('compare-link-y')?.addEventListener('change', (e) => {
  state.compare.linkY = e.target.checked;
  renderCompareCharts();
});

SLOTS.forEach((slot) => {
  const col = compareColumn(slot);
  col?.querySelector('.compare-select')?.addEventListener('change', (e) => {
    const picked = allSpecimens[Number(e.target.value)];
    if (picked) setCompareSlot(slot, { mineral: picked.mineral, specimen: picked.specimen });
  });
  // Clicking a column's header makes it the one the sidebar fills
  col?.querySelector('.compare-col-header')?.addEventListener('click', () => {
    state.compare.focus = slot;
    SLOTS.forEach((s) => compareColumn(s)?.classList.toggle('focused', s === slot));
  });
});

// Application entry point: manages routing, view state, and specimen rendering

import './style.css';
import Plotly from 'plotly.js-dist-min';
import { MEASUREMENT_CONFIGS } from './config.js';
import { buildCatalog } from './catalog.js';
import { parseCsvRaw } from './parsers.js';
import { isCompactChart, render2DChart } from './plot2d.js';
import { renderCrystal3D } from './crystal3d.js';
import { renderMicroscopyGallery } from './microscopy.js';
import { renderCompositionView } from './composition.js';
import { renderHomePage } from './home.js';
import {
  buildSidebar,
  clearActiveSpecimen,
  renderMeasurementNote,
  renderMeasurementTabs,
  renderMetadataBox
} from './ui.js';

const catalog = buildCatalog();

const state = {
  view: 'home',
  activeMineral: Object.keys(catalog)[0] || '',
  activeSpecimen: '',
  activeMeasurement: ''
};

if (state.activeMineral) {
  state.activeSpecimen = Object.keys(catalog[state.activeMineral].specimens)[0] || '';
}

initFromHash();
buildSidebar(catalog, state, (mineral, specKey) => selectSpecimen(mineral, specKey));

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
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (window.innerWidth >= 760) closeDrawer();
    const chartDiv = document.getElementById('chart');
    if (state.view !== 'specimen' || !chartDiv || chartDiv.dataset.view !== 'plot2d') return;
    const wasCompact = chartDiv.dataset.compact === 'true';
    if (isCompactChart(chartDiv) !== wasCompact) renderCurrentView();
  }, 200);
});

window.addEventListener('hashchange', () => {
  const prevView = state.view;
  const prevMineral = state.activeMineral;
  const prevSpecimen = state.activeSpecimen;
  const prevMeas = state.activeMeasurement;

  initFromHash();

  if (state.view === 'home') {
    if (prevView !== 'home') showHome(false);
    return;
  }

  if (
    prevView !== 'specimen' ||
    state.activeMineral !== prevMineral ||
    state.activeSpecimen !== prevSpecimen ||
    state.activeMeasurement !== prevMeas
  ) {
    selectSpecimen(state.activeMineral, state.activeSpecimen, state.activeMeasurement, false);
  }
});

if (state.view === 'home' || !state.activeMineral || !state.activeSpecimen) {
  showHome(false);
} else {
  selectSpecimen(state.activeMineral, state.activeSpecimen, state.activeMeasurement, false);
}

function initFromHash() {
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash || rawHash === 'home') {
    state.view = 'home';
    return;
  }

  const params = new URLSearchParams(rawHash);
  const m = params.get('mineral');
  const s = params.get('specimen');
  const meas = params.get('meas');

  if (m && catalog[m]) {
    state.view = 'specimen';
    state.activeMineral = m;
    state.activeSpecimen = s && catalog[m].specimens[s] ? s : Object.keys(catalog[m].specimens)[0];
    if (meas) {
      state.activeMeasurement = meas;
    }
  }
}

function updateHash() {
  const nextHash =
    state.view === 'home'
      ? '#home'
      : `#mineral=${encodeURIComponent(state.activeMineral)}&specimen=${encodeURIComponent(state.activeSpecimen)}&meas=${encodeURIComponent(state.activeMeasurement)}`;

  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}

function syncSidebarSelection() {
  clearActiveSpecimen();
  if (state.view !== 'specimen') return;

  const activeBtn = Array.from(document.querySelectorAll('.subtab-btn')).find(
    (btn) => btn.dataset.mineral === state.activeMineral && btn.dataset.specimen === state.activeSpecimen
  );
  if (activeBtn) {
    activeBtn.classList.add('active');
    activeBtn.closest('.mineral-group')?.classList.add('open');
    activeBtn.closest('.category-group')?.classList.add('open');
  }
}

function setSpecimenChromeVisible(visible) {
  const tabsEl = document.getElementById('measurement-tabs');
  if (tabsEl) {
    if (!visible) tabsEl.innerHTML = '';
    tabsEl.style.display = visible ? '' : 'none';
  }

  const metaPanel = document.querySelector('.meta-panel');
  if (metaPanel) {
    metaPanel.style.display = visible ? '' : 'none';
  }

  document.querySelector('.app-layout')?.classList.toggle('home-mode', !visible);
  document.getElementById('nav-home-btn')?.classList.toggle('active', !visible);
}

function showHome(syncHash = true) {
  state.view = 'home';
  if (syncHash) updateHash();

  document.getElementById('trace-controls')?.remove();
  const chartDiv = document.getElementById('chart');
  if (chartDiv) {
    Plotly.purge(chartDiv);
    setChartView(chartDiv, 'home');
  }

  clearActiveSpecimen();
  setSpecimenChromeVisible(false);

  renderHomePage(chartDiv, catalog, () => {
    if (state.activeMineral && state.activeSpecimen) {
      selectSpecimen(state.activeMineral, state.activeSpecimen);
    }
  });
}

function selectSpecimen(mineral, specimen, preferredMeas = '', syncHash = true) {
  const changedSpecimen =
    state.view !== 'specimen' || state.activeMineral !== mineral || state.activeSpecimen !== specimen;

  state.view = 'specimen';
  state.activeMineral = mineral;
  state.activeSpecimen = specimen;

  closeDrawer();
  if (changedSpecimen) window.scrollTo({ top: 0 });
  syncSidebarSelection();
  setSpecimenChromeVisible(true);

  const specData = catalog[mineral].specimens[specimen];
  const availableMeasKeys = Object.keys(specData.csvs);

  const metaKeysLower = Object.keys(specData.meta).map((k) => k.toLowerCase());
  if (metaKeysLower.includes('grain_size') || metaKeysLower.includes('axial_ratio')) {
    availableMeasKeys.push('Crystal_3D');
  }

  if (specData.images?.length > 0) {
    availableMeasKeys.push('Microscopy');
  }

  if (specData.grainSizeImages?.length > 0) {
    availableMeasKeys.push('Grain_Size');
  }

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
  const csvEntry = specData?.csvs[activeMeasurement];

  renderMeasurementNote(specData?.meta || {}, activeMeasurement);
  document.getElementById('trace-controls')?.remove();
  Plotly.purge(chartDiv);

  // Tells the CSS how to size the panel: plots fill the screen, galleries and
  // tables grow with their content.
  const isContentView = ['Microscopy', 'Grain_Size'].includes(activeMeasurement) || !csvEntry?.rawCsv;
  setChartView(chartDiv, isContentView ? 'content' : 'plot');

  if (activeMeasurement === 'Crystal_3D') {
    setChartView(chartDiv, 'plot');
    chartDiv.innerHTML = '';
    renderCrystal3D(chartDiv, specData?.meta || {}, state);
    return;
  }

  if (activeMeasurement === 'Microscopy') {
    renderMicroscopyGallery(chartDiv, specData?.images || [], specData?.meta || {}, state, 'Microscopy Images');
    return;
  }

  if (activeMeasurement === 'Grain_Size') {
    renderMicroscopyGallery(
      chartDiv,
      specData?.grainSizeImages || [],
      specData?.meta || {},
      state,
      'Grain Size Distribution'
    );
    return;
  }

  if (!csvEntry || !csvEntry.rawCsv) {
    chartDiv.innerHTML = '<p style="padding:2rem;color:#64748b;">No CSV data found for this specimen.</p>';
    return;
  }

  const measConfig = MEASUREMENT_CONFIGS[activeMeasurement] || {
    label: activeMeasurement.replace(/_/g, ' '),
    skipRows: 1,
    subplots: [{ xLabel: 'X', yLabel: 'Y' }],
    traces: [{ name: activeMeasurement, xCol: 0, yCol: 1, color: '#2563eb', subplot: 0 }]
  };

  const data = parseCsvRaw(csvEntry.rawCsv);

  if (measConfig.isComposition) {
    setChartView(chartDiv, 'content');
    chartDiv.innerHTML = '';
    renderCompositionView(chartDiv, data, state);
    return;
  }

  const insetData = csvEntry.insetCsv ? parseCsvRaw(csvEntry.insetCsv) : null;
  chartDiv.innerHTML = '';
  setChartView(chartDiv, 'plot2d');
  render2DChart(chartDiv, data, measConfig, state, insetData);
}

function setChartView(chartDiv, view) {
  chartDiv.dataset.view = view;
  delete chartDiv.dataset.rows;
  delete chartDiv.dataset.compact;
}
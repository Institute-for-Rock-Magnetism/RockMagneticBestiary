// Renders one specimen's measurement into a chart container. Shared by the
// single-specimen view and both columns of Comparison Mode.

import Plotly from 'plotly.js-dist-min';
import { MEASUREMENT_CONFIGS } from './config.js';
import { parseCsvRaw } from './parsers.js';
import { removeTraceControls, render2DChart } from './plot2d.js';
import { renderCrystal3D } from './crystal3d.js';
import { renderMicroscopyGallery } from './microscopy.js';
import { renderCompositionView } from './composition.js';

export function measurementLabel(measKey) {
  return (MEASUREMENT_CONFIGS[measKey] || { label: measKey.replace(/_/g, ' ') }).label;
}

// Measurement tabs a specimen offers: its CSV measurements plus the views
// derived from its metadata and images.
export function availableMeasurements(specData) {
  if (!specData) return [];
  const keys = Object.keys(specData.csvs);

  const metaKeysLower = Object.keys(specData.meta).map((k) => k.toLowerCase());
  if (metaKeysLower.includes('grain_size') || metaKeysLower.includes('axial_ratio')) {
    keys.push('Crystal_3D');
  }
  if (specData.images?.length > 0) keys.push('Microscopy');
  if (specData.grainSizeImages?.length > 0) keys.push('Grain_Size');

  return keys;
}

// Tells the CSS how to size the container: plots fill the screen, galleries
// and tables grow with their content.
export function setChartView(chartDiv, view) {
  chartDiv.dataset.view = view;
  delete chartDiv.dataset.rows;
  delete chartDiv.dataset.compact;
}

function showMessage(chartDiv, text) {
  setChartView(chartDiv, 'content');
  chartDiv.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'chart-empty';
  p.textContent = text;
  chartDiv.appendChild(p);
}

// Returns a promise that resolves once the content has been drawn
export function renderMeasurementInto(chartDiv, catalog, mineral, specimen, measKey) {
  if (!chartDiv) return Promise.resolve();

  const specData = catalog[mineral]?.specimens[specimen];
  const context = { activeMineral: mineral, activeSpecimen: specimen, activeMeasurement: measKey };

  removeTraceControls(chartDiv);
  Plotly.purge(chartDiv);

  if (!specData) {
    showMessage(chartDiv, 'Specimen not found.');
    return Promise.resolve();
  }

  if (!availableMeasurements(specData).includes(measKey)) {
    showMessage(chartDiv, `No ${measurementLabel(measKey)} data for ${specData.meta.Label || specimen}.`);
    return Promise.resolve();
  }

  if (measKey === 'Crystal_3D') {
    setChartView(chartDiv, 'plot');
    chartDiv.innerHTML = '';
    renderCrystal3D(chartDiv, specData.meta || {}, context);
    return Promise.resolve();
  }

  if (measKey === 'Microscopy' || measKey === 'Grain_Size') {
    setChartView(chartDiv, 'content');
    const images = measKey === 'Microscopy' ? specData.images : specData.grainSizeImages;
    const heading = measKey === 'Microscopy' ? 'Microscopy Images' : 'Grain Size Distribution';
    renderMicroscopyGallery(chartDiv, images || [], specData.meta || {}, context, heading);
    return Promise.resolve();
  }

  const csvEntry = specData.csvs[measKey];
  if (!csvEntry?.rawCsv) {
    showMessage(chartDiv, 'No CSV data found for this specimen.');
    return Promise.resolve();
  }

  const measConfig = MEASUREMENT_CONFIGS[measKey] || {
    label: measKey.replace(/_/g, ' '),
    skipRows: 1,
    subplots: [{ xLabel: 'X', yLabel: 'Y' }],
    traces: [{ name: measKey, xCol: 0, yCol: 1, color: '#2563eb', subplot: 0 }]
  };

  const data = parseCsvRaw(csvEntry.rawCsv);

  if (measConfig.isComposition) {
    setChartView(chartDiv, 'content');
    chartDiv.innerHTML = '';
    renderCompositionView(chartDiv, data, context);
    return Promise.resolve();
  }

  const insetData = csvEntry.insetCsv ? parseCsvRaw(csvEntry.insetCsv) : null;
  setChartView(chartDiv, 'plot2d');
  chartDiv.innerHTML = '';
  return render2DChart(chartDiv, data, measConfig, context, insetData);
}

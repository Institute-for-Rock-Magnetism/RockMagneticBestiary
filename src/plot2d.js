// Renders 2D Plotly charts, subplot grids, and interactive trace checkboxes

import Plotly from 'plotly.js-dist-min';
import {
  buildAcFrequencyTraces,
  buildExplicitTraces,
  buildFieldScanTraces,
  buildHysteresisTraces,
  buildJtTraces,
  buildThermomagneticTraces
} from './parsers.js';
import { formatUnits } from './units.js';

const GRID_COLOR = '#e2e8f0';

// Below this plot width, use the phone layout: tighter margins, smaller text,
// a two-line title and the legend under the plot instead of beside it.
const COMPACT_WIDTH = 640;

// Trace checkboxes sit just above their own chart, so two charts can each have one
export function removeTraceControls(chartDiv) {
  const prev = chartDiv?.previousElementSibling;
  if (prev?.classList.contains('trace-controls')) prev.remove();
}

export function isCompactChart(chartDiv) {
  const width = chartDiv?.clientWidth || window.innerWidth;
  return width < COMPACT_WIDTH;
}

function chartTitle(context, label, compact) {
  const { activeMineral, activeSpecimen } = context;
  return compact
    ? `${activeMineral} (${activeSpecimen})<br>${label}`
    : `${activeMineral} (${activeSpecimen}) — ${label}`;
}

function legendLayout(compact) {
  return compact
    ? { orientation: 'h', x: 0, xanchor: 'left', y: 0, yanchor: 'bottom', yref: 'container', font: { size: 11 } }
    : { orientation: 'v', x: 1.02, xanchor: 'left', y: 1, yanchor: 'top' };
}

// On phones, drop the title below Plotly's toolbar so they don't overlap
function titlePosition(compact) {
  return compact
    ? { y: 1, yref: 'container', yanchor: 'top', pad: { t: 40 } }
    : { y: 0.98, yanchor: 'top' };
}

// On phones the legend sits under the plot. Its height depends on how the
// entries wrap, so measure it after drawing and make room for it.
const COMPACT_BOTTOM = 48;

function fitCompactLegend(chartDiv) {
  const legend = chartDiv.querySelector('.legend');
  if (!legend) return;
  const needed = COMPACT_BOTTOM + Math.ceil(legend.getBoundingClientRect().height) + 6;
  if (Math.abs((chartDiv.layout?.margin?.b || 0) - needed) > 2) {
    Plotly.relayout(chartDiv, { 'margin.b': needed });
  }
}

// Returns a promise that resolves once the plot has been drawn
export function render2DChart(chartDiv, data, measConfig, context, insetData = null) {
  if (!chartDiv) return Promise.resolve();

  const { activeMineral, activeSpecimen, activeMeasurement } = context;

  removeTraceControls(chartDiv);

  const compact = isCompactChart(chartDiv);
  chartDiv.dataset.compact = String(compact);

  const plotConfig = {
    responsive: true,
    displaylogo: false,
    toImageButtonOptions: { filename: `${activeMineral}-${activeSpecimen}-${activeMeasurement}` }
  };

  if (measConfig.dynamicFreq && insetData) {
    return renderAcWithInsetSubplots(chartDiv, data, insetData, measConfig, context, plotConfig, compact);
  }

  let traces = [];
  let chartMeta = null;

  if (measConfig.dynamicFreq) {
    traces = buildAcFrequencyTraces(data);
  } else if (measConfig.dynamicLoops) {
    chartMeta = buildFieldScanTraces(data, measConfig);
    traces = chartMeta.traces;
  } else if (measConfig.dynamicThermo) {
    chartMeta = buildThermomagneticTraces(data, measConfig);
    traces = chartMeta.traces;
  } else if (measConfig.dynamicJt) {
    chartMeta = buildJtTraces(data);
    traces = chartMeta.traces;
  } else if (measConfig.dynamicHysteresis) {
    chartMeta = buildHysteresisTraces(data);
    traces = chartMeta.traces;
  } else {
    const explicitResult = buildExplicitTraces(data, measConfig);
    traces = explicitResult.traces;
    if (measConfig.autoDetectUnits) {
      chartMeta = explicitResult;
    }
  }

  const baseSubplots = measConfig.subplots || [{ xLabel: 'X', yLabel: 'Y' }];
  const subplotCount = chartMeta?.subplotCount || baseSubplots.length;
  const subplots = Array.from({ length: subplotCount }, (_, idx) => baseSubplots[idx] || baseSubplots[0]);
  const isStacked = subplots.length > 1;
  chartDiv.dataset.rows = String(subplots.length);

  if (measConfig.showCheckboxes && traces.length > 0) {
    renderTraceCheckboxes(chartDiv, traces, measConfig);
  }

  const hasSubplotTitles = isStacked && chartMeta?.subplotTitles?.length;
  const layout = {
    autosize: true,
    font: compact ? { size: 11 } : undefined,
    title: {
      text: chartTitle(context, measConfig.label, compact),
      font: { size: compact ? 14 : 18 },
      ...titlePosition(compact)
    },
    legend: legendLayout(compact),
    margin: compact
      ? { t: hasSubplotTitles ? 116 : 100, r: 12, b: COMPACT_BOTTOM, l: 62 }
      : { t: hasSubplotTitles ? 80 : 65, r: 150, b: 60, l: 85 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    hovermode: 'closest'
  };

  const yGap = 0.14;
  if (isStacked) {
    layout.grid = {
      rows: subplots.length,
      columns: 1,
      pattern: 'independent',
      roworder: 'top to bottom',
      xgap: 0,
      ygap: yGap
    };
  }

  const annotations = [];

  subplots.forEach((sp, idx) => {
    const suffix = idx === 0 ? '' : `${idx + 1}`;
    const isBottom = idx === subplots.length - 1;

    // Every axis title goes through the unit formatter, whether it came from
    // config.js or from a CSV header (e.g. "Am2" -> "Am²", "(C)" -> "(°C)")
    const resolvedXLabel = formatUnits(chartMeta?.xLabels?.[idx] || (isBottom && chartMeta?.xLabel) || sp.xLabel);
    const resolvedYLabel = formatUnits(chartMeta?.yLabels?.[idx] || chartMeta?.yLabel || sp.yLabel);

    const subplotTraces = traces.filter((tr) => tr.yaxis === `y${suffix}`);
    const numericYValues = subplotTraces.flatMap((tr) =>
      (tr.y || []).filter((v) => typeof v === 'number' && Number.isFinite(v)).map(Math.abs)
    );
    const maxAbsY = numericYValues.length > 0 ? Math.max(...numericYValues) : 0;
    const resolvedExp = sp.exponentformat || (maxAbsY > 0 && maxAbsY < 0.01 ? 'e' : 'none');

    layout[`xaxis${suffix}`] = {
      title: isBottom && resolvedXLabel ? { text: resolvedXLabel } : undefined,
      matches: isStacked && !isBottom ? `x${subplots.length}` : undefined,
      showticklabels: isBottom,
      zeroline: sp.xZeroLine ?? false,
      gridcolor: GRID_COLOR
    };

    layout[`yaxis${suffix}`] = {
      title: resolvedYLabel ? { text: resolvedYLabel } : undefined,
      zeroline: sp.yZeroLine ?? true,
      gridcolor: GRID_COLOR,
      exponentformat: resolvedExp
    };

    if (isStacked && chartMeta?.subplotTitles?.[idx]) {
      const rowHeight = (1 - yGap * (subplots.length - 1)) / subplots.length;
      const panelTop = 1 - idx * (rowHeight + yGap);

      annotations.push({
        text: `<b>${chartMeta.subplotTitles[idx]}</b>`,
        x: 0.01,
        y: panelTop + 0.01,
        xref: 'paper',
        yref: 'paper',
        xanchor: 'left',
        yanchor: 'bottom',
        showarrow: false,
        font: { size: 13, color: '#334155' }
      });
    }
  });

  if (chartMeta?.note) {
    annotations.push({
      text: `<b>${formatUnits(chartMeta.note)}</b>`,
      x: 0.98,
      y: 0.98,
      xref: 'paper',
      yref: 'paper',
      xanchor: 'right',
      yanchor: 'top',
      showarrow: false,
      bgcolor: 'rgba(255, 255, 255, 0.92)',
      bordercolor: '#d6d3cb',
      borderwidth: 1,
      borderpad: 6,
      font: { family: 'IBM Plex Mono, monospace', size: 12, color: '#141413' }
    });
  }

  if (annotations.length > 0) {
    layout.annotations = annotations;
  }

  Plotly.purge(chartDiv);
  return Plotly.react(chartDiv, traces, layout, plotConfig).then(() => {
    if (compact) fitCompactLegend(chartDiv);
  });
}

function renderAcWithInsetSubplots(chartDiv, mainData, insetData, measConfig, context, plotConfig, compact) {

  const mainTraces = buildAcFrequencyTraces(mainData, {
    xInAxis: 'x',
    yInAxis: 'y',
    xQuadAxis: 'x2',
    yQuadAxis: 'y2',
    showLegend: true
  });

  const insetTraces = buildAcFrequencyTraces(insetData, {
    xInAxis: 'x3',
    yInAxis: 'y3',
    xQuadAxis: 'x4',
    yQuadAxis: 'y4',
    showLegend: false
  });

  // Desktop: full sweep on the left, detail inset on the right.
  // Phone: all four panels stacked in one column.
  chartDiv.dataset.rows = compact ? '4' : '2';
  const d = compact
    ? { x: [[0, 1], [0, 1]], y: [[0.8, 1], [0.56, 0.76], [0.24, 0.44], [0, 0.2]] }
    : { x: [[0, 0.52], [0.6, 1]], y: [[0.54, 1], [0, 0.46], [0.54, 1], [0, 0.46]] };

  const layout = {
    autosize: true,
    font: compact ? { size: 11 } : undefined,
    title: {
      text: chartTitle(context, measConfig.label, compact),
      font: { size: compact ? 14 : 18 },
      ...titlePosition(compact)
    },
    legend: legendLayout(compact),
    margin: compact
      ? { t: 120, r: 12, b: COMPACT_BOTTOM, l: 62 }
      : { t: 80, r: 140, b: 60, l: 85 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    hovermode: 'closest',

    xaxis: { domain: d.x[0], anchor: 'y', matches: 'x2', showticklabels: false, zeroline: false, gridcolor: GRID_COLOR },
    yaxis: { domain: d.y[0], anchor: 'x', autorange: true, title: { text: "In-Phase χ' (m³/kg)" }, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    xaxis2: { domain: d.x[0], anchor: 'y2', autorange: true, title: { text: 'Temperature (K)' }, zeroline: false, gridcolor: GRID_COLOR },
    yaxis2: { domain: d.y[1], anchor: 'x2', autorange: true, title: { text: "Quadrature χ'' (m³/kg)" }, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    xaxis3: { domain: d.x[1], anchor: 'y3', matches: 'x4', showticklabels: false, zeroline: false, gridcolor: GRID_COLOR },
    yaxis3: { domain: d.y[2], anchor: 'x3', autorange: true, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    xaxis4: { domain: d.x[1], anchor: 'y4', autorange: true, title: { text: 'Temperature (K) — Detail' }, zeroline: false, gridcolor: GRID_COLOR },
    yaxis4: { domain: d.y[3], anchor: 'x4', autorange: true, title: { text: "Quadrature χ'' (m³/kg)" }, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    annotations: compact
      ? [
          { text: 'Full Sweep', x: 0.5, y: 1, yanchor: 'bottom', xref: 'paper', yref: 'paper', showarrow: false, font: { size: 12, color: '#475569' } },
          { text: 'Detail Inset', x: 0.5, y: 0.45, yanchor: 'bottom', xref: 'paper', yref: 'paper', showarrow: false, font: { size: 12, color: '#475569' } }
        ]
      : [
          { text: 'Full Sweep', x: 0.26, y: 1.05, xref: 'paper', yref: 'paper', showarrow: false, font: { size: 13, color: '#475569' } },
          { text: 'Detail Inset', x: 0.80, y: 1.05, xref: 'paper', yref: 'paper', showarrow: false, font: { size: 13, color: '#475569' } }
        ]
  };

  Plotly.purge(chartDiv);
  return Plotly.react(chartDiv, [...mainTraces, ...insetTraces], layout, plotConfig).then(() => {
    if (compact) fitCompactLegend(chartDiv);
  });
}

function renderTraceCheckboxes(chartDiv, traces, measConfig = {}) {
  const bar = document.createElement('div');
  bar.className = 'trace-controls';

  const traceConfigs = measConfig.traces || [];
  const groups = new Map();

  traces.forEach((trace, idx) => {
    const cfg = traceConfigs.find((c) => c.name === trace.name) || traceConfigs[idx] || {};
    const groupLabel = trace.group || cfg.group || trace.name;

    if (!groups.has(groupLabel)) {
      groups.set(groupLabel, {
        label: groupLabel,
        color: cfg.color || trace.line?.color || '#141413',
        visible: trace.visible === true || trace.visible === undefined,
        indices: []
      });
    }
    groups.get(groupLabel).indices.push(idx);
  });

  groups.forEach(({ label, color, visible, indices }) => {
    const labelEl = document.createElement('label');
    labelEl.className = 'trace-checkbox';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = visible;
    checkbox.style.accentColor = color;

    checkbox.addEventListener('change', () => {
      Plotly.restyle(chartDiv, { visible: checkbox.checked }, indices);
    });

    const swatch = document.createElement('span');
    swatch.className = 'trace-swatch';
    swatch.style.backgroundColor = color;

    labelEl.appendChild(checkbox);
    labelEl.appendChild(swatch);
    labelEl.appendChild(document.createTextNode(label));
    bar.appendChild(labelEl);
  });

  chartDiv.parentNode?.insertBefore(bar, chartDiv);
}
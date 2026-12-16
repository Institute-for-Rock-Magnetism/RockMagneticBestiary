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

const GRID_COLOR = '#e2e8f0';

export function render2DChart(chartDiv, data, measConfig, context, insetData = null) {
  if (!chartDiv) return;

  const { activeMineral, activeSpecimen, activeMeasurement } = context;

  document.getElementById('trace-controls')?.remove();

  const plotConfig = {
    responsive: true,
    displaylogo: false,
    toImageButtonOptions: { filename: `${activeMineral}-${activeSpecimen}-${activeMeasurement}` }
  };

  if (measConfig.dynamicFreq && insetData) {
    renderAcWithInsetSubplots(chartDiv, data, insetData, measConfig, context, plotConfig);
    return;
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

  if (measConfig.showCheckboxes && traces.length > 0) {
    renderTraceCheckboxes(chartDiv, traces, measConfig);
  }

  const layout = {
    autosize: true,
    height: isStacked ? 680 : undefined,
    title: {
      text: `${activeMineral} (${activeSpecimen}) — ${measConfig.label}`,
      font: { size: 18 },
      y: 0.98,
      yanchor: 'top'
    },
    legend: {
      orientation: 'v',
      x: 1.02,
      xanchor: 'left',
      y: 1,
      yanchor: 'top'
    },
    margin: {
      t: isStacked && chartMeta?.subplotTitles?.length ? 80 : 65,
      r: 150,
      b: 60,
      l: 85
    },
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

    const resolvedXLabel = chartMeta?.xLabels?.[idx] || (isBottom && chartMeta?.xLabel) || sp.xLabel;
    const resolvedYLabel = chartMeta?.yLabels?.[idx] || chartMeta?.yLabel || sp.yLabel;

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
      text: `<b>${chartMeta.note}</b>`,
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
  Plotly.react(chartDiv, traces, layout, plotConfig);
}

function renderAcWithInsetSubplots(chartDiv, mainData, insetData, measConfig, context, plotConfig) {
  const { activeMineral, activeSpecimen } = context;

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

  const layout = {
    autosize: true,
    title: {
      text: `${activeMineral} (${activeSpecimen}) — ${measConfig.label}`,
      font: { size: 18 },
      y: 0.98,
      yanchor: 'top'
    },
    legend: {
      orientation: 'v',
      x: 1.02,
      xanchor: 'left',
      y: 1,
      yanchor: 'top'
    },
    margin: { t: 80, r: 140, b: 60, l: 85 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    hovermode: 'closest',

    xaxis: { domain: [0, 0.52], anchor: 'y', matches: 'x2', showticklabels: false, zeroline: false, gridcolor: GRID_COLOR },
    yaxis: { domain: [0.54, 1], anchor: 'x', autorange: true, title: { text: "In-Phase χ' (m³/kg)" }, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    xaxis2: { domain: [0, 0.52], anchor: 'y2', autorange: true, title: { text: 'Temperature (K)' }, zeroline: false, gridcolor: GRID_COLOR },
    yaxis2: { domain: [0, 0.46], anchor: 'x2', autorange: true, title: { text: "Quadrature χ'' (m³/kg)" }, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    xaxis3: { domain: [0.60, 1], anchor: 'y3', matches: 'x4', showticklabels: false, zeroline: false, gridcolor: GRID_COLOR },
    yaxis3: { domain: [0.54, 1], anchor: 'x3', autorange: true, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    xaxis4: { domain: [0.60, 1], anchor: 'y4', autorange: true, title: { text: 'Temperature (K) — Detail' }, zeroline: false, gridcolor: GRID_COLOR },
    yaxis4: { domain: [0, 0.46], anchor: 'x4', autorange: true, title: { text: "Quadrature χ'' (m³/kg)" }, zeroline: true, gridcolor: GRID_COLOR, exponentformat: 'e' },

    annotations: [
      { text: 'Full Sweep', x: 0.26, y: 1.05, xref: 'paper', yref: 'paper', showarrow: false, font: { size: 13, color: '#475569' } },
      { text: 'Detail Inset', x: 0.80, y: 1.05, xref: 'paper', yref: 'paper', showarrow: false, font: { size: 13, color: '#475569' } }
    ]
  };

  Plotly.purge(chartDiv);
  Plotly.react(chartDiv, [...mainTraces, ...insetTraces], layout, plotConfig);
}

function renderTraceCheckboxes(chartDiv, traces, measConfig = {}) {
  const bar = document.createElement('div');
  bar.id = 'trace-controls';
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
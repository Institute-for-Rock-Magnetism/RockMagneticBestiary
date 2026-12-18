// Handles turning raw CSV text into Plotly trace objects

import Papa from 'papaparse';
import { formatHeaderLabel } from './units.js';

const LOOP_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];

// Hysteresis loops: fixed colors by processing stage, matched on the column name
const HYSTERESIS_COLORS = [
  { match: /raw/i, color: '#b4b4b4' }, // raw data: light gray
  { match: /slope/i, color: '#2563eb' }, // slope-corrected: blue
  { match: /offset/i, color: '#dc2626' } // offset-corrected: red
];

const THERMO_BLOCK_STYLES = {
  JsT:            { name: 'Js (in-field)',    color: '#d97706', subplot: 0 },
  FC:             { name: 'FC',               color: '#2563eb', subplot: 0 },
  ZFC:            { name: 'ZFC',              color: '#dc2626', subplot: 0 },
  RTSIRM_cooling: { name: 'RTSIRM (cooling)', color: '#0f172a', subplot: 1 },
  RTSIRM_warming: { name: 'RTSIRM (warming)', color: '#16a34a', subplot: 1 }
};

function isFiniteNum(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

// Axis labels from CSV headers: readable names for raw instrument columns,
// superscript powers, °C, etc. (see units.js)
function formatChemicalUnits(label) {
  return formatHeaderLabel(label || '');
}

function formatTempUnits(label) {
  return formatHeaderLabel(label || '');
}

function formatSusceptibilityHeader(rawHeader) {
  if (!rawHeader) return null;
  const trimmed = rawHeader.trim();
  if (/^k\s*\/\s*k0$/i.test(trimmed)) {
    return 'Normalized Susceptibility (k/k₀)';
  }
  return formatChemicalUnits(trimmed)
    .replace(/\bchi\b/gi, 'χ')
    .replace(/\bk0\b/g, 'k₀');
}

function getRainbowColor(index, total) {
  if (total <= 1) return 'hsl(0, 85%, 48%)';
  const hue = Math.round((index / (total - 1)) * 270);
  return `hsl(${hue}, 82%, 45%)`;
}

function extractPoints(dataRows, xCol, yCol) {
  const pts = [];
  for (const row of dataRows) {
    const xVal = row[xCol];
    const yVal = row[yCol];
    if (isFiniteNum(xVal) && isFiniteNum(yVal)) {
      pts.push({ x: xVal, y: yVal });
    }
  }
  return pts;
}

function filterByDirection(pts, direction) {
  const x = [];
  const y = [];
  let inTargetSegment = false;

  for (let i = 1; i < pts.length; i++) {
    const dt = pts[i].x - pts[i - 1].x;
    if (dt === 0) continue;

    const isHeating = dt > 0;
    const matchesTrace =
      (direction === 'heating' && isHeating) ||
      (direction === 'cooling' && !isHeating);

    if (matchesTrace) {
      if (!inTargetSegment) {
        if (x.length > 0) {
          x.push(null);
          y.push(null);
        }
        x.push(pts[i - 1].x);
        y.push(pts[i - 1].y);
        inTargetSegment = true;
      }
      x.push(pts[i].x);
      y.push(pts[i].y);
    } else {
      inTargetSegment = false;
    }
  }

  return { x, y };
}

export function parseCsvRaw(rawCsv) {
  const { data } = Papa.parse(rawCsv, {
    header: false,
    dynamicTyping: true,
    skipEmptyLines: true
  });
  return data;
}

export function buildExplicitTraces(data, measConfig) {
  if (!Array.isArray(data) || data.length === 0) {
    return { traces: [], xLabel: null, yLabel: null, note: null };
  }

  const skipRows = measConfig.skipRows ?? 1;
  const headerRow = skipRows > 0 ? (data[skipRows - 1] || []).map((h) => String(h || '').trim()) : [];
  const dataRows = data.slice(skipRows);

  let detectedXLabel = null;
  let detectedYLabel = null;
  let detectedNote = null;

  const traces = (measConfig.traces || [])
    .map((t) => {
      const rawXHeader = headerRow[t.xCol];
      const rawYHeader = headerRow[t.yCol];
      if (!detectedXLabel && rawXHeader) detectedXLabel = formatTempUnits(rawXHeader);
      if (!detectedYLabel && rawYHeader) detectedYLabel = formatSusceptibilityHeader(rawYHeader);

      if (!detectedNote && measConfig.detectTempNote) {
        const minCol = Math.min(t.xCol, t.yCol);
        const maxCol = Math.max(t.xCol, t.yCol);
        for (let c = Math.max(0, minCol - 1); c <= Math.min(headerRow.length - 1, maxCol + 1); c++) {
          if (/^temp/i.test(headerRow[c] || '')) {
            const tempUnit = headerRow[c].match(/\(([^)]+)\)/)?.[1] || 'K';
            const temps = dataRows.map((r) => r[c]).filter(isFiniteNum);
            if (temps.length > 0) {
              const meanT = Math.round((temps.reduce((s, v) => s + v, 0) / temps.length) * 10) / 10;
              detectedNote = `Temperature: ${meanT} ${tempUnit}`;
            }
            break;
          }
        }
      }

      const pts = extractPoints(dataRows, t.xCol, t.yCol);
      const { x, y } = measConfig.splitByDirection
        ? filterByDirection(pts, t.direction)
        : { x: pts.map((p) => p.x), y: pts.map((p) => p.y) };

      if (x.length === 0) return null;

      const spIdx = t.subplot || 0;
      const axisSuffix = spIdx === 0 ? '' : `${spIdx + 1}`;

      return {
        x,
        y,
        xaxis: `x${axisSuffix}`,
        yaxis: `y${axisSuffix}`,
        mode: t.mode || 'lines+markers',
        name: t.name,
        visible: t.defaultVisible !== false,
        line: { width: 2.2, color: t.color },
        marker: { size: 4, color: t.color },
        connectgaps: false
      };
    })
    .filter(Boolean);

  return { traces, xLabel: detectedXLabel, yLabel: detectedYLabel, note: detectedNote };
}

export function buildAcFrequencyTraces(data, options = {}) {
  if (!Array.isArray(data) || data.length < 2) return [];

  const {
    xInAxis = 'x',
    yInAxis = 'y',
    xQuadAxis = 'x2',
    yQuadAxis = 'y2',
    showLegend = true
  } = options;

  const headers = (data[0] || []).map((h) => String(h || '').trim());
  const dataRows = data.slice(1);
  const freqMap = new Map();

  headers.forEach((header, colIdx) => {
    if (colIdx === 0) return;

    const match = header.match(/^(X''|X')\s*\(([^)]+)\)/i);
    if (match) {
      const component = match[1];
      const freqLabel = match[2].trim();
      const numericFreq = parseFloat(freqLabel) || 0;

      if (!freqMap.has(freqLabel)) {
        freqMap.set(freqLabel, { label: freqLabel, numericFreq, inPhaseCol: null, quadCol: null });
      }
      const entry = freqMap.get(freqLabel);
      if (component === "X'") entry.inPhaseCol = colIdx;
      if (component === "X''") entry.quadCol = colIdx;
    }
  });

  const frequencies = Array.from(freqMap.values()).sort((a, b) => a.numericFreq - b.numericFreq);
  const traces = [];

  frequencies.forEach((freq, idx) => {
    const color = getRainbowColor(idx, frequencies.length);
    const xIn = [];
    const yIn = [];
    const xQuad = [];
    const yQuad = [];

    for (const row of dataRows) {
      const temp = row[0];
      if (!isFiniteNum(temp)) continue;

      if (freq.inPhaseCol !== null && isFiniteNum(row[freq.inPhaseCol])) {
        xIn.push(temp);
        yIn.push(row[freq.inPhaseCol]);
      }

      if (freq.quadCol !== null && isFiniteNum(row[freq.quadCol])) {
        xQuad.push(temp);
        yQuad.push(row[freq.quadCol]);
      }
    }

    if (xIn.length > 0) {
      traces.push({
        x: xIn,
        y: yIn,
        xaxis: xInAxis,
        yaxis: yInAxis,
        mode: 'lines+markers',
        name: freq.label,
        legendgroup: freq.label,
        showlegend: showLegend,
        line: { width: 2, color },
        marker: { size: 4, color }
      });
    }

    if (xQuad.length > 0) {
      traces.push({
        x: xQuad,
        y: yQuad,
        xaxis: xQuadAxis,
        yaxis: yQuadAxis,
        mode: 'lines+markers',
        name: freq.label,
        legendgroup: freq.label,
        showlegend: false,
        line: { width: 2, color },
        marker: { size: 4, color }
      });
    }
  });

  return traces;
}

export function buildThermomagneticTraces(data, measConfig) {
  if (!Array.isArray(data) || data.length < 2) {
    return { traces: [], xLabel: null, yLabel: null, note: null };
  }

  const groupRow = (data[0] || []).map((c) => String(c || '').trim());
  const headerRow = (data[1] || []).map((c) => String(c || '').trim());
  const dataRows = data.slice(measConfig.skipRows ?? 2);
  const allowedBlocks = new Set(measConfig.blockFilter || []);

  const traces = [];
  let detectedXLabel = null;
  let detectedYLabel = null;
  let note = null;
  let lastGroupTitle = '';

  for (let col = 0; col < headerRow.length; col++) {
    const hCell = headerRow[col];
    if (!/^field/i.test(hCell)) continue;

    let tempCol = null;
    let magCol = null;
    let endCol = col + 1;
    for (let c = col + 1; c < Math.min(col + 5, headerRow.length); c++) {
      if (!headerRow[c]) break;
      endCol = c;
      if (/^temp/i.test(headerRow[c])) tempCol = c;
      else if (/^mag|^moment|^suscept|^j\b|^m\b/i.test(headerRow[c])) magCol = c;
    }

    if (tempCol === null || magCol === null) continue;

    const rawGroupTitle = groupRow
      .slice(col, endCol + 1)
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (rawGroupTitle) lastGroupTitle = rawGroupTitle;
    const groupTitle = rawGroupTitle || lastGroupTitle;

    let blockKey = null;
    if (/js[\s_-]*t|in[\s_-]*field/.test(groupTitle)) blockKey = 'JsT';
    else if (/\bzfc\b/.test(groupTitle)) blockKey = 'ZFC';
    else if (/\bfc\b/.test(groupTitle)) blockKey = 'FC';
    else if (/rt[\s_-]*sirm|sirm|remanen/.test(groupTitle)) {
      if (/warm|heat/.test(groupTitle)) blockKey = 'RTSIRM_warming';
      else if (/cool/.test(groupTitle)) blockKey = 'RTSIRM_cooling';
      else blockKey = 'RTSIRM_auto';
    }

    if (!blockKey) continue;

    const xLabel = formatChemicalUnits(headerRow[tempCol]);
    const yLabel = formatChemicalUnits(headerRow[magCol]);
    const fieldUnit = hCell.match(/\(([^)]+)\)/)?.[1] || 'T';

    if (!detectedXLabel) detectedXLabel = xLabel;
    if (!detectedYLabel) detectedYLabel = yLabel;

    const x = [];
    const y = [];
    let fieldVal = null;

    for (const row of dataRows) {
      const xv = row[tempCol];
      const yv = row[magCol];
      if (isFiniteNum(xv) && isFiniteNum(yv)) {
        x.push(xv);
        y.push(yv);
        if (fieldVal === null && isFiniteNum(row[col])) {
          fieldVal = row[col];
        }
      }
    }

    if (x.length === 0) continue;

    if (blockKey === 'RTSIRM_auto') {
      blockKey = x[x.length - 1] >= x[0] ? 'RTSIRM_warming' : 'RTSIRM_cooling';
    }

    if (allowedBlocks.size > 0 && !allowedBlocks.has(blockKey)) continue;

    if (blockKey === 'JsT' && fieldVal !== null) {
      note = `Applied Field: ${fieldVal} ${fieldUnit}`;
    }

    const style = THERMO_BLOCK_STYLES[blockKey];
    const axisSuffix = style.subplot === 0 ? '' : `${style.subplot + 1}`;

    traces.push({
      x,
      y,
      xaxis: `x${axisSuffix}`,
      yaxis: `y${axisSuffix}`,
      mode: 'lines+markers',
      name: style.name,
      visible: true,
      line: { width: 2.2, color: style.color },
      marker: { size: 4, color: style.color }
    });
  }

  return { traces, xLabel: detectedXLabel, yLabel: detectedYLabel, note };
}

export function buildFieldScanTraces(data, measConfig) {
  if (!Array.isArray(data) || data.length < 2) {
    return { traces: [], xLabel: null, yLabel: null, note: null };
  }

  const groupRow = (data[0] || []).map((h) => String(h || '').trim());
  const headerRow = (data[1] || []).map((h) => String(h || '').trim());
  const dataRows = data.slice(measConfig.skipRows ?? 2);
  const loopBlocks = [];

  let detectedXLabel = null;
  let detectedYLabel = null;

  headerRow.forEach((cell, colIdx) => {
    if (!/^field/i.test(cell)) return;

    let tempCol = null;
    let magCol = null;
    for (let c = colIdx + 1; c < Math.min(colIdx + 5, headerRow.length); c++) {
      if (!headerRow[c]) break;
      if (/^temp/i.test(headerRow[c])) tempCol = c;
      else if (/^mag|^moment|^j\b|^m\b/i.test(headerRow[c])) magCol = c;
    }

    if (magCol === null) return;

    if (!detectedXLabel) detectedXLabel = formatChemicalUnits(headerRow[colIdx]);
    if (!detectedYLabel) detectedYLabel = formatChemicalUnits(headerRow[magCol]);

    const tempUnit = tempCol !== null
      ? (headerRow[tempCol].match(/\(([^)]+)\)/)?.[1] || 'K')
      : 'K';

    const x = [];
    const y = [];
    const temps = [];

    for (const row of dataRows) {
      const fVal = row[colIdx];
      const mVal = row[magCol];
      if (isFiniteNum(fVal) && isFiniteNum(mVal)) {
        x.push(fVal);
        y.push(mVal);
        if (tempCol !== null && isFiniteNum(row[tempCol])) {
          temps.push(row[tempCol]);
        }
      }
    }

    if (x.length > 0) {
      const meanTemp = temps.length
        ? Math.round((temps.reduce((sum, v) => sum + v, 0) / temps.length) * 10) / 10
        : null;
      const tempLabel = meanTemp !== null ? `${meanTemp} ${tempUnit}` : `Loop ${loopBlocks.length + 1}`;

      const blockTitle = groupRow
        .slice(colIdx, colIdx + 4)
        .filter(Boolean)
        .join(' ');
      const customLabel = blockTitle && !/^field\s*scan$/i.test(blockTitle) ? blockTitle : null;

      loopBlocks.push({
        name: customLabel || tempLabel,
        tempText: meanTemp !== null ? tempLabel : null,
        numericTemp: meanTemp ?? colIdx,
        x,
        y
      });
    }
  });

  loopBlocks.sort((a, b) => a.numericTemp - b.numericTemp);

  const traces = loopBlocks.map((loop, idx) => {
    const color = loopBlocks.length === 1
      ? '#2563eb'
      : `hsl(${Math.round((1 - idx / (loopBlocks.length - 1)) * 240)}, 82%, 45%)`;

    return {
      x: loop.x,
      y: loop.y,
      xaxis: 'x',
      yaxis: 'y',
      mode: 'lines+markers',
      name: loop.name,
      visible: true,
      line: { width: 2.2, color },
      marker: { size: 4, color }
    };
  });

  const note = loopBlocks.length === 1 && loopBlocks[0].tempText
    ? `Temperature: ${loopBlocks[0].tempText}`
    : null;

  return { traces, xLabel: detectedXLabel, yLabel: detectedYLabel, note };
}

export function buildJtTraces(data) {
  if (!Array.isArray(data) || data.length < 2) {
    return { traces: [], xLabel: null, yLabel: null, xLabels: [], yLabels: [], subplotCount: 1, subplotTitles: [] };
  }

  const row0 = (data[0] || []).map((c) => String(c || '').trim());
  const row1 = (data[1] || []).map((c) => String(c || '').trim());

  const hasRow1Temp = row1.some((c) => /^temp/i.test(c));
  const headerRow = hasRow1Temp ? row1 : row0;
  const groupRow = hasRow1Temp ? row0 : [];
  const dataRows = data.slice(hasRow1Temp ? 2 : 1);

  const blocks = [];
  for (let col = 0; col < headerRow.length; col++) {
    if (!/^temp/i.test(headerRow[col])) continue;

    const magCol = col + 1;
    if (magCol >= headerRow.length || !headerRow[magCol]) continue;

    const groupTitle = (groupRow[col] || groupRow[magCol] || `Run ${blocks.length + 1}`).trim();
    blocks.push({
      title: groupTitle,
      xCol: col,
      yCol: magCol,
      xLabel: formatTempUnits(headerRow[col]),
      yLabel: formatTempUnits(headerRow[magCol])
    });

    col = magCol;
  }

  const COLORS = { heating: '#dc2626', cooling: '#2563eb' };
  const traces = [];
  const subplotTitles = blocks.map((b) => b.title);
  const xLabels = blocks.map((b) => b.xLabel);
  const yLabels = blocks.map((b) => b.yLabel);

  blocks.forEach((block, idx) => {
    const axisSuffix = idx === 0 ? '' : `${idx + 1}`;
    const pts = extractPoints(dataRows, block.xCol, block.yCol);
    if (pts.length === 0) return;

    const segments = { heating: { x: [], y: [] }, cooling: { x: [], y: [] } };
    let activeDir = null;

    for (let i = 1; i < pts.length; i++) {
      const dt = pts[i].x - pts[i - 1].x;
      if (dt === 0) continue;

      const dir = dt > 0 ? 'heating' : 'cooling';
      if (activeDir !== dir) {
        if (segments[dir].x.length > 0) {
          segments[dir].x.push(null);
          segments[dir].y.push(null);
        }
        segments[dir].x.push(pts[i - 1].x);
        segments[dir].y.push(pts[i - 1].y);
        activeDir = dir;
      }
      segments[dir].x.push(pts[i].x);
      segments[dir].y.push(pts[i].y);
    }

    if (segments.heating.x.length === 0 && segments.cooling.x.length === 0) {
      segments.heating.x = pts.map((p) => p.x);
      segments.heating.y = pts.map((p) => p.y);
    }

    const prefix = blocks.length > 1 ? `${block.title} — ` : '';

    if (segments.heating.x.length > 0) {
      traces.push({
        x: segments.heating.x,
        y: segments.heating.y,
        xaxis: `x${axisSuffix}`,
        yaxis: `y${axisSuffix}`,
        mode: 'lines+markers',
        name: `${prefix}Heating`,
        group: `${prefix}Heating`,
        visible: true,
        line: { width: 2.2, color: COLORS.heating },
        marker: { size: 4, color: COLORS.heating },
        connectgaps: false
      });
    }

    if (segments.cooling.x.length > 0) {
      traces.push({
        x: segments.cooling.x,
        y: segments.cooling.y,
        xaxis: `x${axisSuffix}`,
        yaxis: `y${axisSuffix}`,
        mode: 'lines+markers',
        name: `${prefix}Cooling`,
        group: `${prefix}Cooling`,
        visible: true,
        line: { width: 2.2, color: COLORS.cooling },
        marker: { size: 4, color: COLORS.cooling },
        connectgaps: false
      });
    }
  });

  return {
    traces,
    xLabel: xLabels[0] || null,
    yLabel: yLabels[0] || null,
    xLabels,
    yLabels,
    subplotCount: Math.max(1, blocks.length),
    subplotTitles
  };
}

export function buildHysteresisTraces(data) {
  if (!Array.isArray(data) || data.length < 2) {
    return { traces: [], xLabel: null, yLabel: null };
  }

  const row0 = (data[0] || []).map((c) => String(c || '').trim());
  const row1 = (data[1] || []).map((c) => String(c || '').trim());

  const hasRow1Field = row1.some((c) => /field/i.test(c));
  const headerRow = hasRow1Field ? row1 : row0;
  const dataRows = data.slice(hasRow1Field ? 2 : 1);

  const isFieldHeader = (h) => /^[^\w]*(applied\s*)?field\b/i.test(h);

  const traces = [];
  let detectedXLabel = null;
  let detectedYLabel = null;
  let lastFieldCol = null;

  headerRow.forEach((cell, colIdx) => {
    if (!cell) return;

    if (isFieldHeader(cell)) {
      lastFieldCol = colIdx;
      if (!detectedXLabel) detectedXLabel = formatChemicalUnits(cell);
      return;
    }

    if (lastFieldCol === null) return;

    const pts = extractPoints(dataRows, lastFieldCol, colIdx);
    if (pts.length === 0) return;

    const traceName = cell.replace(/\s*\([^)]*\)\s*$/, '').trim() || `Loop ${traces.length + 1}`;
    const yHeaderWithUnits = formatChemicalUnits(cell);

    if (!detectedYLabel) {
      const unitMatch = yHeaderWithUnits.match(/\(([^)]+)\)/);
      detectedYLabel = unitMatch ? `Magnetization (${unitMatch[1]})` : yHeaderWithUnits;
    }

    const color =
      HYSTERESIS_COLORS.find((c) => c.match.test(traceName))?.color ||
      LOOP_COLORS[traces.length % LOOP_COLORS.length];

    traces.push({
      x: pts.map((p) => p.x),
      y: pts.map((p) => p.y),
      xaxis: 'x',
      yaxis: 'y',
      mode: 'lines+markers',
      name: traceName,
      visible: true,
      line: { width: 2.2, color },
      marker: { size: 4, color }
    });
  });

  return {
    traces,
    xLabel: detectedXLabel,
    yLabel: detectedYLabel
  };
}
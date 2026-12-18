// 3D crystal mesh builders and 3D Plotly scene renderer

import Plotly from 'plotly.js-dist-min';
import { parseMetaField } from './catalog.js';
import { isCompactChart } from './plot2d.js';

const GRID_COLOR = '#cbd5e1';

const BOX_FACES = {
  i: [0, 0, 4, 4, 0, 0, 1, 1, 2, 2, 3, 3],
  j: [1, 2, 5, 6, 1, 5, 2, 6, 3, 7, 0, 4],
  k: [2, 3, 6, 7, 5, 4, 6, 5, 7, 6, 4, 7]
};

const BOX_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7]
];

export function renderCrystal3D(chartDiv, meta, context) {
  if (!chartDiv) return;

  const { activeMineral, activeSpecimen } = context;
  const grainRaw = parseMetaField(meta, 'grain_size') || '1';
  const axialRaw = parseMetaField(meta, 'axial_ratio') || '1';
  const betaRaw = parseMetaField(meta, 'beta_angle');

  // Default to monoclinic pseudo-hexagonal plate for Pyrrhotite when no habit is specified
  const defaultHabit = (activeMineral || '').toLowerCase().includes('pyrrhotite')
    ? 'monoclinic tabular'
    : 'octahedral';
  const habitRaw = (parseMetaField(meta, 'crystal_habit') || defaultHabit).toLowerCase();

  const grainMatch = grainRaw.match(/([\d.]+)\s*([a-zA-Zµμ]*)/);
  const baseDim = grainMatch ? Math.max(1e-6, parseFloat(grainMatch[1]) || 1) : 1;
  // grain_size is typed as "0.3 um" in metadata.txt; show it as µm
  const unit = (grainMatch?.[2] || 'units').replace(/^[uμ](?=m$)/, 'µ');

  const parsedRatio = parseFloat(axialRaw);
  const rawRatio = Number.isFinite(parsedRatio) && parsedRatio > 0 ? parsedRatio : 1;

  const isAcicular = habitRaw.includes('acicular') || habitRaw.includes('needle');
  const isSphere = habitRaw.includes('spher') || habitRaw.includes('ellip') || habitRaw.includes('round');
  const isMonoclinic = habitRaw.includes('monoclinic') || habitRaw.includes('pyrrhotite');
  const isTabular = habitRaw.includes('tabular') || habitRaw.includes('platy') || habitRaw.includes('plate');

  // Monoclinic beta angle in degrees (default 90.4° for 4C pyrrhotite; 90° for orthogonal systems)
  const parsedBeta = parseFloat(betaRaw);
  const betaDeg = Number.isFinite(parsedBeta) && parsedBeta > 0 && parsedBeta < 180
    ? parsedBeta
    : (isMonoclinic ? 90.4 : 90);

  // Acicular crystals with ratio < 1 are recorded as width/length (a/c), so invert for elongation.
  // Tabular/platy crystals with ratio < 1 are genuinely flat along c (c/a < 1).
  const elongation = isAcicular && rawRatio < 1 ? 1 / rawRatio : rawRatio;

  const cDim = isAcicular ? baseDim : baseDim * elongation;
  const aDim = isAcicular ? baseDim / elongation : baseDim;

  const halfA = aDim / 2;
  const halfC = cDim / 2;

  let geom;
  if (isSphere) {
    geom = buildEllipsoid(halfA, halfC);
  } else if (isMonoclinic && !habitRaw.includes('prism')) {
    geom = buildMonoclinicHexPrism(halfA, halfC, betaDeg);
  } else if (habitRaw.includes('hex') || isTabular) {
    geom = buildHexagonalPrism(halfA, halfC);
  } else if (isMonoclinic) {
    geom = buildMonoclinicPrism(halfA, halfC, betaDeg);
  } else if (isAcicular || habitRaw.includes('prism') || habitRaw.includes('cub') || habitRaw.includes('tetrag')) {
    geom = buildRectangularPrism(halfA, halfC);
  } else {
    geom = buildOctahedron(halfA, halfC);
  }

  const meshTrace = {
    type: 'mesh3d',
    x: geom.x,
    y: geom.y,
    z: geom.z,
    i: geom.i,
    j: geom.j,
    k: geom.k,
    color: isMonoclinic ? '#d97706' : '#3b82f6',
    opacity: isSphere ? 0.78 : 0.74,
    flatshading: !isSphere,
    lighting: { ambient: 0.65, diffuse: 0.78, specular: isSphere ? 0.45 : 0.25 },
    name: `${habitRaw} crystal`,
    hoverinfo: 'text',
    text: buildHoverText({ habitRaw, aDim, cDim, unit, rawRatio, elongation, isSphere, isMonoclinic, betaDeg })
  };

  const edgeTrace = {
    type: 'scatter3d',
    mode: 'lines',
    x: geom.edgeX,
    y: geom.edgeY,
    z: geom.edgeZ,
    line: { color: isMonoclinic ? '#78350f' : '#1e3a8a', width: isSphere ? 2.5 : 4 },
    hoverinfo: 'skip',
    showlegend: false
  };

  const maxCoordX = Math.max(...geom.x.map(Math.abs));
  const maxExtent = Math.max(maxCoordX, halfA, halfC) * 1.15;
  const betaTitleSuffix = isMonoclinic ? `, β = ${betaDeg}°` : '';

  const layout = {
    title: {
      text: isCompactChart(chartDiv)
        ? `${activeMineral} (${activeSpecimen})<br>Idealized Crystal (axial ratio = ${rawRatio}${betaTitleSuffix})`
        : `${activeMineral} (${activeSpecimen}) — Idealized Crystal (axial ratio = ${rawRatio}${betaTitleSuffix})`,
      font: { size: isCompactChart(chartDiv) ? 13 : 17 }
    },
    margin: { t: 60, r: 20, b: 20, l: 20 },
    paper_bgcolor: 'transparent',
    showlegend: false,
    scene: {
      aspectmode: 'data',
      // Plotly needs { text } here; a plain string title is ignored and shows "x/y/z"
      xaxis: { title: { text: `a (${unit})` }, range: [-maxExtent, maxExtent], gridcolor: GRID_COLOR },
      yaxis: { title: { text: `b (${unit})` }, range: [-maxExtent, maxExtent], gridcolor: GRID_COLOR },
      zaxis: { title: { text: `c (${unit})` }, range: [-maxExtent, maxExtent], gridcolor: GRID_COLOR },
      camera: { eye: { x: 1.45, y: 1.45, z: 0.85 } }
    }
  };

  Plotly.react(chartDiv, [meshTrace, edgeTrace], layout, {
    responsive: true,
    displaylogo: false,
    toImageButtonOptions: { filename: `${activeMineral}-${activeSpecimen}-3DCrystal` }
  });
}

function buildHoverText({ habitRaw, aDim, cDim, unit, rawRatio, elongation, isSphere, isMonoclinic, betaDeg }) {
  if (isSphere) {
    return [
      `Habit: ${habitRaw}`,
      `Diameter (a): ${aDim.toPrecision(3)} ${unit}`,
      `Polar Axis (c): ${cDim.toPrecision(3)} ${unit}`,
      `Axial Ratio: ${rawRatio}`
    ].join('<br>');
  }

  const betaLine = isMonoclinic ? `<br>Monoclinic Angle (β): ${betaDeg}°` : '';
  const aspectNote = elongation < 1
    ? `aspect c/a = ${elongation.toFixed(2)}:1`
    : `elongation ${elongation.toFixed(1)}:1`;

  return [
    `Habit: ${habitRaw}`,
    `Basal Width (a): ${aDim.toPrecision(3)} ${unit}`,
    `Thickness / Length (c): ${cDim.toPrecision(3)} ${unit}`,
    `Axial Ratio: ${rawRatio} (${aspectNote})${betaLine}`
  ].join('<br>');
}

function buildOctahedron(rA, rC) {
  const x = [rA, 0, -rA, 0, 0, 0];
  const y = [0, rA, 0, -rA, 0, 0];
  const z = [0, 0, 0, 0, rC, -rC];
  const i = [4, 4, 4, 4, 5, 5, 5, 5];
  const j = [0, 1, 2, 3, 1, 2, 3, 0];
  const k = [1, 2, 3, 0, 0, 1, 2, 3];

  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 0], [4, 1], [4, 2], [4, 3],
    [5, 0], [5, 1], [5, 2], [5, 3]
  ];
  return { x, y, z, i, j, k, ...buildEdgeArrays(x, y, z, edges) };
}

function buildRectangularPrism(rA, rC) {
  return buildMonoclinicPrism(rA, rC, 90);
}

// Monoclinic parallelepiped prism with oblique angle beta between a-axis (X) and c-axis (Z)
function buildMonoclinicPrism(rA, rC, betaDeg = 90.4) {
  const betaRad = (betaDeg * Math.PI) / 180;
  const xShift = betaDeg === 90 ? 0 : rC * (Math.cos(betaRad) / Math.sin(betaRad));

  const x = [
    -rA - xShift, rA - xShift, rA - xShift, -rA - xShift,
    -rA + xShift, rA + xShift, rA + xShift, -rA + xShift
  ];
  const y = [-rA, -rA, rA, rA, -rA, -rA, rA, rA];
  const z = [-rC, -rC, -rC, -rC, rC, rC, rC, rC];

  return { x, y, z, ...BOX_FACES, ...buildEdgeArrays(x, y, z, BOX_EDGES) };
}

function buildHexagonalPrism(rA, rC) {
  return buildMonoclinicHexPrism(rA, rC, 90);
}

// Pseudo-hexagonal monoclinic prism/plate (standard 4C pyrrhotite crystal habit)
function buildMonoclinicHexPrism(rA, rC, betaDeg = 90.4) {
  const betaRad = (betaDeg * Math.PI) / 180;
  const xShift = betaDeg === 90 ? 0 : rC * (Math.cos(betaRad) / Math.sin(betaRad));

  const x = [];
  const y = [];
  const z = [];
  for (let ring = 0; ring < 2; ring++) {
    const zVal = ring === 0 ? -rC : rC;
    const shearX = ring === 0 ? -xShift : xShift;
    for (let s = 0; s < 6; s++) {
      const angle = (s * Math.PI) / 3;
      x.push(rA * Math.cos(angle) + shearX);
      y.push(rA * Math.sin(angle));
      z.push(zVal);
    }
  }

  // Center vertices for bottom (12) and top (13) basal pinacoid faces
  x.push(-xShift, xShift);
  y.push(0, 0);
  z.push(-rC, rC);

  const i = [];
  const j = [];
  const k = [];
  const edges = [];
  for (let s = 0; s < 6; s++) {
    const next = (s + 1) % 6;
    i.push(s, next);
    j.push(next, next + 6);
    k.push(s + 6, s + 6);
    i.push(12, 13);
    j.push(next, s + 6);
    k.push(s, next + 6);
    edges.push([s, next], [s + 6, next + 6], [s, s + 6]);
  }
  return { x, y, z, i, j, k, ...buildEdgeArrays(x, y, z, edges) };
}

function buildEllipsoid(rA, rC, latSteps = 24, lonSteps = 32) {
  const x = [];
  const y = [];
  const z = [];
  const i = [];
  const j = [];
  const k = [];

  for (let lat = 0; lat <= latSteps; lat++) {
    const phi = (Math.PI * lat) / latSteps;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let lon = 0; lon <= lonSteps; lon++) {
      const theta = (2 * Math.PI * lon) / lonSteps;
      x.push(rA * sinPhi * Math.cos(theta));
      y.push(rA * sinPhi * Math.sin(theta));
      z.push(rC * cosPhi);
    }
  }

  const rowStride = lonSteps + 1;
  for (let lat = 0; lat < latSteps; lat++) {
    for (let lon = 0; lon < lonSteps; lon++) {
      const a = lat * rowStride + lon;
      const b = a + rowStride;
      const c = a + 1;
      const d = b + 1;

      i.push(a, c);
      j.push(b, b);
      k.push(c, d);
    }
  }

  const edgeX = [];
  const edgeY = [];
  const edgeZ = [];
  const ringSteps = 64;
  const planes = [
    (t) => [rA * Math.cos(t), rA * Math.sin(t), 0],
    (t) => [rA * Math.cos(t), 0, rC * Math.sin(t)],
    (t) => [0, rA * Math.cos(t), rC * Math.sin(t)]
  ];

  planes.forEach((pointAt, idx) => {
    if (idx > 0) {
      edgeX.push(null);
      edgeY.push(null);
      edgeZ.push(null);
    }
    for (let s = 0; s <= ringSteps; s++) {
      const [px, py, pz] = pointAt((2 * Math.PI * s) / ringSteps);
      edgeX.push(px);
      edgeY.push(py);
      edgeZ.push(pz);
    }
  });

  return { x, y, z, i, j, k, edgeX, edgeY, edgeZ };
}

function buildEdgeArrays(x, y, z, edges) {
  const edgeX = [];
  const edgeY = [];
  const edgeZ = [];
  for (const [a, b] of edges) {
    edgeX.push(x[a], x[b], null);
    edgeY.push(y[a], y[b], null);
    edgeZ.push(z[a], z[b], null);
  }
  return { edgeX, edgeY, edgeZ };
}
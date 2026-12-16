// Renders chemical composition data table and Plotly bar chart

import Plotly from 'plotly.js-dist-min';

const GRID_COLOR = '#e2e8f0';
const SUB_DIGITS = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉'
};

export function renderCompositionView(chartDiv, data, context) {
  if (!chartDiv) return;
  Plotly.purge(chartDiv);

  const { activeMineral, activeSpecimen } = context;
  let unitLabel = 'wt. %';
  const rows = [];

  for (const row of Array.isArray(data) ? data : []) {
    if (!Array.isArray(row)) continue;

    // Find first non-empty string cell and first numeric cell in the row
    let label = '';
    let numVal = NaN;

    for (const cell of row) {
      if (cell === null || cell === undefined || String(cell).trim() === '') continue;
      if (typeof cell === 'number' && Number.isFinite(cell)) {
        if (Number.isNaN(numVal)) numVal = cell;
      } else {
        const str = String(cell).trim();
        const parsed = Number(str);
        if (Number.isFinite(parsed) && str !== '') {
          if (Number.isNaN(numVal)) numVal = parsed;
        } else if (!label) {
          label = str;
        }
      }
    }

    // Header row (e.g., ["", "wt. %"]) has a unit string and no component label
    if (label && Number.isNaN(numVal)) {
      unitLabel = label;
      continue;
    }

    if (label && Number.isFinite(numVal)) {
      rows.push({
        rawName: label,
        displayName: formatFormulaUnicode(label),
        htmlName: formatFormulaHtml(label),
        value: numVal
      });
    }
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'composition-view';

  const heading = document.createElement('h3');
  heading.className = 'composition-heading';
  heading.textContent = `${activeMineral} (${activeSpecimen}) — Chemical Composition (${unitLabel})`;
  wrapper.appendChild(heading);

  if (rows.length === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.style.color = '#64748b';
    emptyMsg.textContent = 'No valid composition values found in CSV.';
    wrapper.appendChild(emptyMsg);
    chartDiv.innerHTML = '';
    chartDiv.appendChild(wrapper);
    return;
  }

  const contentGrid = document.createElement('div');
  contentGrid.className = 'composition-grid';

  // 1. Table Card
  const tableCard = document.createElement('div');
  tableCard.className = 'composition-table-card';

  const nonTotalRows = rows.filter((item) => !/^total$/i.test(item.rawName));
  const totalRow = rows.find((item) => /^total$/i.test(item.rawName));
  const computedTotal = nonTotalRows.reduce((sum, item) => sum + item.value, 0);
  const displayTotal = totalRow ? totalRow.value : Number(computedTotal.toFixed(2));

  const table = document.createElement('table');
  table.className = 'composition-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>Component</th>
        <th>${escapeHtml(unitLabel)}</th>
      </tr>
    </thead>
    <tbody>
      ${nonTotalRows
        .map(
          (item) => `
        <tr>
          <td>${item.htmlName}</td>
          <td>${item.value}</td>
        </tr>`
        )
        .join('')}
    </tbody>
    <tfoot>
      <tr>
        <td><strong>Total</strong></td>
        <td><strong>${displayTotal}</strong></td>
      </tr>
    </tfoot>
  `;
  tableCard.appendChild(table);

  // 2. Bar Chart Card
  const plotCard = document.createElement('div');
  plotCard.className = 'composition-plot-card';

  contentGrid.appendChild(tableCard);
  contentGrid.appendChild(plotCard);
  wrapper.appendChild(contentGrid);

  chartDiv.innerHTML = '';
  chartDiv.appendChild(wrapper);

  const maxVal = Math.max(...nonTotalRows.map((item) => item.value), 1);

  const barTrace = {
    type: 'bar',
    x: nonTotalRows.map((item) => item.displayName),
    y: nonTotalRows.map((item) => item.value),
    text: nonTotalRows.map((item) => `${item.value}`),
    textposition: 'outside',
    cliponaxis: false,
    marker: {
      color: '#2563eb',
      line: { color: '#1e3a8a', width: 1 }
    },
    hovertemplate: `%{x}: %{y} ${escapeHtml(unitLabel)}<extra></extra>`
  };

  const layout = {
    margin: { t: 35, r: 25, b: 85, l: 75 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    xaxis: {
      title: { text: 'Component', standoff: 14 },
      automargin: true,
      gridcolor: GRID_COLOR
    },
    yaxis: {
      title: { text: unitLabel, standoff: 12 },
      automargin: true,
      range: [0, maxVal * 1.18],
      gridcolor: GRID_COLOR,
      zeroline: true
    }
  };

  Plotly.react(plotCard, [barTrace], layout, {
    responsive: true,
    displaylogo: false,
    toImageButtonOptions: { filename: `${activeMineral}-${activeSpecimen}-Composition` }
  });
}

function formatFormulaHtml(formula) {
  return escapeHtml(formula).replace(/([A-Za-z\)])(\d+)/g, '$1<sub>$2</sub>');
}

function formatFormulaUnicode(formula) {
  return String(formula).replace(/([A-Za-z\)])(\d+)/g, (_, letter, digits) => {
    return letter + digits.split('').map((d) => SUB_DIGITS[d] || d).join('');
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
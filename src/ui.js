// Manages sidebar elements, measurement tabs, metadata cards, and measurement notes

import { MEASUREMENT_CONFIGS } from './config.js';

const HIDDEN_META_KEYS = new Set(['label', 'grain_size', 'axial_ratio', 'crystal_habit']);

export function buildSidebar(catalog, state, onSelectSpecimen) {
  const nav = document.getElementById('mineral-tabs');
  if (!nav) return;
  nav.innerHTML = '';

  const isSpecimenView = state.view !== 'home';

  // Group minerals under their parent category
  const byCategory = {};
  Object.entries(catalog).forEach(([mineral, entry]) => {
    const cat = entry._category || 'Other';
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push([mineral, entry.specimens]);
  });

  Object.entries(byCategory).forEach(([category, mineralEntries]) => {
    const catGroup = document.createElement('div');
    catGroup.className = 'category-group';

    const containsActiveMineral = mineralEntries.some(([m]) => m === state.activeMineral);
    if (containsActiveMineral) catGroup.classList.add('open');

    const catHeader = document.createElement('button');
    catHeader.type = 'button';
    catHeader.className = 'category-header';
    catHeader.innerHTML = `<span>${category}</span><span class="chevron">▶</span>`;
    catHeader.addEventListener('click', () => catGroup.classList.toggle('open'));

    const mineralList = document.createElement('div');
    mineralList.className = 'category-minerals';

    mineralEntries.forEach(([mineral, specimens]) => {
      const group = document.createElement('div');
      group.className = 'mineral-group';
      if (mineral === state.activeMineral) group.classList.add('open');

      const header = document.createElement('button');
      header.type = 'button';
      header.className = 'mineral-header';
      header.innerHTML = `<span>${mineral}</span><span class="chevron">▶</span>`;
      header.addEventListener('click', () => group.classList.toggle('open'));

      const subList = document.createElement('div');
      subList.className = 'subtab-list';

      Object.entries(specimens).forEach(([specKey, specData]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'subtab-btn';
        btn.textContent = specData.meta.Label || specKey;
        btn.dataset.mineral = mineral;
        btn.dataset.specimen = specKey;

        if (isSpecimenView && mineral === state.activeMineral && specKey === state.activeSpecimen) {
          btn.classList.add('active');
        }

        btn.addEventListener('click', () => {
          clearActiveSpecimen();
          btn.classList.add('active');
          onSelectSpecimen(mineral, specKey);
        });

        subList.appendChild(btn);
      });

      group.appendChild(header);
      group.appendChild(subList);
      mineralList.appendChild(group);
    });

    catGroup.appendChild(catHeader);
    catGroup.appendChild(mineralList);
    nav.appendChild(catGroup);
  });
}

export function clearActiveSpecimen() {
  document.querySelectorAll('.subtab-btn.active').forEach((b) => {
    b.classList.remove('active');
    delete b.dataset.slot;
  });
}

export function renderMetadataBox(mineral, specimen, meta) {
  const metaBox = document.getElementById('sample-meta');
  if (!metaBox) return;
  metaBox.innerHTML = metadataHtml(mineral, specimen, meta);
}

export function metadataHtml(mineral, specimen, meta) {
  const lines = [
    `<strong>Mineral:</strong> ${mineral}`,
    `<strong>Specimen:</strong> ${specimen}`
  ];

  for (const [key, val] of Object.entries(meta)) {
    const lowerKey = key.trim().toLowerCase();
    const isPerMeasurement = ['note_', 'source_', 'caption_'].some((p) => lowerKey.startsWith(p));
    if (!HIDDEN_META_KEYS.has(lowerKey) && !isPerMeasurement) {
      lines.push(`<strong>${key}:</strong> ${val}`);
    }
  }

  return lines.join('<br/>');
}

// Fills the Note and Source cards in the right-hand panel for this measurement
export function renderMeasurementNote(meta, measKey) {
  fillCard('measurement-note', measurementNoteHtml(meta, measKey));
  fillCard('measurement-source', measurementSourceHtml(meta, measKey));
}

function fillCard(id, html) {
  const box = document.getElementById(id);
  if (!box) return;
  box.innerHTML = html;
  box.hidden = !html;
  box.style.display = html ? 'block' : 'none';
}

// Finds a per-measurement metadata entry such as "Note_AC_Susceptibility" or
// "Source_Hysteresis_Loop". A shorter key also matches, so "Note_AC" covers
// every AC_Susceptibility measurement.
function measurementEntry(meta, prefix, measKey) {
  if (!measKey) return '';
  const normalizedMeas = measKey.replace(/_Shifted$/i, '').toLowerCase();
  const targetKey = `${prefix}${normalizedMeas}`;

  const matchedEntry = Object.entries(meta).find(([k]) => {
    const lower = k.trim().toLowerCase();
    return lower === targetKey || (lower.startsWith(prefix) && lower.length > prefix.length && targetKey.startsWith(lower));
  });
  return matchedEntry?.[1] || '';
}

// Where and how the measurement was made: instrument, date, operator, ...
// Returns '' when the specimen has no Source entry for this measurement
export function measurementSourceHtml(meta, measKey) {
  const text = measurementEntry(meta, 'source_', measKey);
  if (!text) return '';
  return `
    <div class="note-header">Source</div>
    <p class="note-body">${text}</p>
  `;
}

// Returns '' when the specimen has no note for this measurement
export function measurementNoteHtml(meta, measKey) {
  const text = measurementEntry(meta, 'note_', measKey);
  if (!text) return '';
  const config = MEASUREMENT_CONFIGS[measKey] || { label: measKey.replace(/_/g, ' ') };
  return `
    <div class="note-header">📝 ${config.label} Note</div>
    <p class="note-body">${text}</p>
  `;
}

// partialKeys (comparison mode): measurements only one of the two specimens has,
// mapped to a tooltip such as "Only available for A"
export function renderMeasurementTabs(measKeys, activeMeasurement, onSelectMeasurement, partialKeys = new Map()) {
  const bar = document.getElementById('measurement-tabs');
  if (!bar) return;
  bar.innerHTML = '';

  measKeys.forEach((key) => {
    const config = MEASUREMENT_CONFIGS[key] || { label: key.replace(/_/g, ' ') };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'meas-btn';
    btn.textContent = config.label;

    if (key === activeMeasurement) {
      btn.classList.add('active');
    }

    if (partialKeys.has(key)) {
      btn.classList.add('partial');
      btn.title = partialKeys.get(key);
    }

    btn.addEventListener('click', () => {
      document.querySelectorAll('.meas-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      btn.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      onSelectMeasurement(key);
    });

    bar.appendChild(btn);
  });

  // On phones the tabs are one swipeable row; bring the selected one into view
  bar.querySelector('.meas-btn.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
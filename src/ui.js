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
  document.querySelectorAll('.subtab-btn.active').forEach((b) => b.classList.remove('active'));
}

export function renderMetadataBox(mineral, specimen, meta) {
  const metaBox = document.getElementById('sample-meta');
  if (!metaBox) return;

  const lines = [
    `<strong>Mineral:</strong> ${mineral}`,
    `<strong>Specimen:</strong> ${specimen}`
  ];

  for (const [key, val] of Object.entries(meta)) {
    const lowerKey = key.trim().toLowerCase();
    if (!HIDDEN_META_KEYS.has(lowerKey) && !lowerKey.startsWith('note_') && !lowerKey.startsWith('caption_')) {
      lines.push(`<strong>${key}:</strong> ${val}`);
    }
  }

  metaBox.innerHTML = lines.join('<br/>');
}

export function renderMeasurementNote(meta, measKey) {
  let noteBox = document.getElementById('measurement-note');

  if (!noteBox) {
    const metaBox = document.getElementById('sample-meta');
    if (!metaBox) return;
    noteBox = document.createElement('div');
    noteBox.id = 'measurement-note';
    noteBox.className = 'measurement-note';
    metaBox.insertAdjacentElement('afterend', noteBox);
  }

  const normalizedMeas = measKey.replace(/_Shifted$/i, '').toLowerCase();
  const targetKey = `note_${normalizedMeas}`;

  const matchedEntry = Object.entries(meta).find(([k]) => {
    const lower = k.trim().toLowerCase();
    return lower === targetKey || (lower.startsWith('note_') && lower.length > 5 && targetKey.startsWith(lower));
  });

  if (matchedEntry && matchedEntry[1]) {
    const config = MEASUREMENT_CONFIGS[measKey] || { label: measKey.replace(/_/g, ' ') };
    noteBox.innerHTML = `
      <div class="note-header">📝 ${config.label} Note</div>
      <p class="note-body">${matchedEntry[1]}</p>
    `;
    noteBox.hidden = false;
    noteBox.style.display = 'block';
  } else {
    noteBox.hidden = true;
    noteBox.style.display = 'none';
    noteBox.innerHTML = '';
  }
}

export function renderMeasurementTabs(measKeys, activeMeasurement, onSelectMeasurement) {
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
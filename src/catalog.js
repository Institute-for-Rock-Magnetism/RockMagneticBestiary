// Scans src/data/<Category>/<Mineral>/<Specimen>/ and parses specimen CSVs, images, and metadata.txt

const csvModules = import.meta.glob('./data/**/*.{csv,CSV}', {
  query: '?raw',
  import: 'default',
  eager: true
});

const metaModules = import.meta.glob('./data/**/metadata.txt', {
  query: '?raw',
  import: 'default',
  eager: true
});

const imageModules = import.meta.glob('./data/**/*.{png,PNG,jpg,JPG,jpeg,JPEG,webp,WEBP}', {
  import: 'default',
  eager: true
});

function parseDataPath(path) {
  // Expected: "./data/<Category>/<Mineral>/<Specimen>/<fileName>"
  // Fallback: "./data/<Mineral>/<Specimen>/<fileName>"
  const parts = path.replace(/^\.\/data\//, '').split('/');
  if (parts.length === 4) {
    const [category, mineral, specimen, fileName] = parts;
    return { category, mineral, specimen, fileName };
  }
  if (parts.length === 3) {
    const [mineral, specimen, fileName] = parts;
    return { category: 'Other', mineral, specimen, fileName };
  }
  return null;
}

export function buildCatalog() {
  const tree = {};

  const ensureSpecimen = (category, mineral, specimen) => {
    if (!tree[mineral]) {
      tree[mineral] = { _category: category, specimens: {} };
    }
    if (!tree[mineral].specimens[specimen]) {
      tree[mineral].specimens[specimen] = {
        meta: {},
        csvs: {},
        images: [],
        grainSizeImages: []
      };
    }
  };

  for (const [path, rawCsv] of Object.entries(csvModules)) {
    const parsed = parseDataPath(path);
    if (!parsed) continue;
    const { category, mineral, specimen, fileName } = parsed;
    ensureSpecimen(category, mineral, specimen);

    const spec = tree[mineral].specimens[specimen];
    const baseName = fileName.replace(/\.csv$/i, '');
    const measKey = baseName.includes('-') ? baseName.split('-').pop() : baseName;

    if (/^JsT_FC_ZFC_RTSIRM$/i.test(measKey)) {
      spec.csvs['FC_ZFC_RTSIRM'] = { fileName, rawCsv };
      spec.csvs['JsT'] = { fileName, rawCsv };
    } else if (/AC_Susceptibility_inset$/i.test(measKey)) {
      spec.csvs['AC_Susceptibility'] = {
        ...spec.csvs['AC_Susceptibility'],
        insetCsv: rawCsv
      };
    } else if (/AC_Susceptibility$/i.test(measKey)) {
      spec.csvs['AC_Susceptibility'] = {
        ...spec.csvs['AC_Susceptibility'],
        fileName,
        rawCsv
      };
    } else {
      spec.csvs[measKey] = {
        ...spec.csvs[measKey],
        fileName,
        rawCsv
      };
    }
  }

  for (const [path, imageUrl] of Object.entries(imageModules)) {
    const parsed = parseDataPath(path);
    if (!parsed) continue;
    const { category, mineral, specimen, fileName } = parsed;
    ensureSpecimen(category, mineral, specimen);

    const spec = tree[mineral].specimens[specimen];
    if (/grain[_-]?size/i.test(fileName)) {
      spec.grainSizeImages.push({ fileName, url: imageUrl });
    } else {
      spec.images.push({ fileName, url: imageUrl });
    }
  }

  // Sort image arrays naturally by filename (e.g., img_1, img_2, img_10)
  const sortByFileName = (a, b) =>
    a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });

  for (const mineralObj of Object.values(tree)) {
    for (const spec of Object.values(mineralObj.specimens)) {
      spec.images.sort(sortByFileName);
      spec.grainSizeImages.sort(sortByFileName);
    }
  }

  for (const [path, rawTxt] of Object.entries(metaModules)) {
    const parsed = parseDataPath(path);
    if (!parsed) continue;
    const { category, mineral, specimen } = parsed;
    ensureSpecimen(category, mineral, specimen);
    tree[mineral].specimens[specimen].meta = parseMetadataTxt(rawTxt);
  }

  return tree;
}

export function parseMetadataTxt(rawTxt) {
  const meta = {};
  if (!rawTxt) return meta;

  for (const line of String(rawTxt).split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      if (key && val) meta[key] = val;
    }
  }
  return meta;
}

export function parseMetaField(meta, targetName) {
  if (!meta || !targetName) return '';
  const target = targetName.toLowerCase();
  const entry = Object.entries(meta).find(([k]) => k.toLowerCase() === target);
  return entry ? entry[1] : '';
}
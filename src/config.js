// Measurement definitions and shared subplot/trace presets

const AC_SUSCEPTIBILITY_SUBPLOTS = [
  { yLabel: "In-Phase χ' (m³/kg)", exponentformat: 'e' },
  { xLabel: 'Temperature (K)', yLabel: "Quadrature χ'' (m³/kg)", exponentformat: 'e' }
];

const FIELD_SCAN_SUBPLOTS = [
  { xLabel: 'Field (T)', yLabel: 'Magnetization (Am²/kg)' }
];

const KT_SUSCEPTIBILITY_CONFIG = {
  label: 'HT Susceptibility',
  skipRows: 1,
  splitByDirection: true,
  autoDetectUnits: true,
  subplots: [
    { xLabel: 'Temperature (°C)', yLabel: 'Bulk Susceptibility χ (m³/kg)' }
  ],
  traces: [
    { name: 'Heating', xCol: 1, yCol: 2, color: '#dc2626', direction: 'heating', subplot: 0 },
    { name: 'Cooling', xCol: 1, yCol: 2, color: '#2563eb', direction: 'cooling', subplot: 0 }
  ]
};

export const MEASUREMENT_CONFIGS = {
  FC_ZFC_RTSIRM: {
    label: 'FC-ZFC & RTSIRM',
    skipRows: 2,
    dynamicThermo: true,
    blockFilter: ['FC', 'ZFC', 'RTSIRM_cooling', 'RTSIRM_warming'],
    subplots: [
      { yLabel: 'Magnetization (Am²/kg)' },
      { xLabel: 'Temperature (K)', yLabel: 'Magnetization (Am²/kg)' }
    ]
  },
  JsT: {
    label: 'LT Js(T)',
    skipRows: 2,
    dynamicThermo: true,
    blockFilter: ['JsT'],
    subplots: [
      { xLabel: 'Temperature (K)', yLabel: 'Magnetization (Am²/kg)' }
    ]
  },
  AC_Susceptibility_inset: {
    label: 'AC Susceptibility Inset',
    skipRows: 1,
    dynamicFreq: true,
    subplots: AC_SUSCEPTIBILITY_SUBPLOTS
  },
  AC_Susceptibility: {
    label: 'AC Susceptibility',
    skipRows: 1,
    dynamicFreq: true,
    subplots: AC_SUSCEPTIBILITY_SUBPLOTS
  },
  Hysteresis_Loop: {
    label: 'Hysteresis Loop',
    dynamicHysteresis: true,
    subplots: [
      { xLabel: 'Applied Field (T)', yLabel: 'Magnetization (Am²/kg)', xZeroLine: true, yZeroLine: true }
    ]
  },
  Backfield: {
    label: 'Backfield Remanence Curve',
    skipRows: 1,
    subplots: [
      { xLabel: 'Backfield (T)', yLabel: 'Remanent Magnetization (Am²/kg)', exponentformat: 'e' }
    ],
    traces: [
      { name: 'Backfield Remanence', xCol: 0, yCol: 1, color: '#7c3aed', subplot: 0 }
    ]
  },
  kT_multi: { ...KT_SUSCEPTIBILITY_CONFIG },
  kT_single: { ...KT_SUSCEPTIBILITY_CONFIG },
  LT_Loops: {
    label: 'LT Hysteresis Loops',
    skipRows: 2,
    dynamicLoops: true,
    showCheckboxes: true,
    subplots: FIELD_SCAN_SUBPLOTS
  },
  '7TLoop': {
    label: '7T Loop',
    skipRows: 2,
    dynamicLoops: true,
    subplots: FIELD_SCAN_SUBPLOTS
  },
  JT: {
    label: 'HT Magnetization (J-T)',
    skipRows: 2,
    dynamicJt: true,
    showCheckboxes: false,
    subplots: [
      { xLabel: 'Temperature (°C)', yLabel: 'Normalized Magnetization J(T) / J(20 °C)' }
    ]
  },
  Crystal_3D: {
    label: '3D Crystal'
  },
  Microscopy: {
    label: 'Microscopy'
  },
  Grain_Size: {
    label: 'Grain Size'
  },
  Composition: {
    label: 'Composition',
    isComposition: true
  }
};
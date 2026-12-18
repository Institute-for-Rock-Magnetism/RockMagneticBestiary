// Formats units in axis labels taken from CSV headers, e.g.
//   "Magnetic Moment (Am2)"   -> "Magnetic Moment (Am²)"
//   "Bulk Susceptibility (m3/kg)" -> "Bulk Susceptibility (m³/kg)"
//   "m3 kg-1", "A m^2"       -> "m³ kg⁻¹", "A m²"
//   "Temperature (C)", "J(20C)" -> "Temperature (°C)", "J(20 °C)"
//   "T [K]"                   -> "T (K)"
// Safe to apply more than once.

const SUPERSCRIPTS = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

function toSuperscript(text) {
  return String(text)
    .split('')
    .map((ch) => SUPERSCRIPTS[ch] ?? ch)
    .join('');
}

// Length units that take powers: m, cm, mm, µm, nm, and A·m (ampere metre)
const LENGTH_UNIT = '(?:A\\s?[·.]?\\s?m|[cmµun]?m)';

// Raw instrument column names that need a readable axis label
const HEADER_ALIASES = [
  // AGICO Kappabridge / CS furnace exports
  [/^TEMP$/, () => 'Temperature (°C)'],
  [/^TSUSC$/, () => 'Total Susceptibility'],
  // Normalized J-T curves, e.g. "J (J(T)/J(20C))"
  [/^J\s*\(\s*J\(T\)\s*\/\s*J\(\s*(\d+)\s*°?\s*C\s*\)\s*\)$/i, (m) => `Normalized Magnetization J(T) / J(${m[1]} °C)`]
];

// For labels read from CSV headers: swap known instrument names for readable
// labels, then format the units
export function formatHeaderLabel(header) {
  const text = String(header ?? '').trim();
  for (const [pattern, toLabel] of HEADER_ALIASES) {
    const match = text.match(pattern);
    if (match) return toLabel(match);
  }
  return formatUnits(text);
}

export function formatUnits(label) {
  if (label === null || label === undefined) return label;
  return (
    String(label)
      .trim()
      // Explicit powers: m^3, A m^2, s^-1
      .replace(/\^\((-?\d+)\)|\^(-?\d+)/g, (_, inParens, bare) => toSuperscript(inParens ?? bare))
      // Bare powers on length units: Am2, m3, cm3 (not inside words like "Fe3")
      .replace(new RegExp(`(^|[^A-Za-z])(${LENGTH_UNIT})(-?[1-9])(?![\\d.])`, 'g'), (_, pre, unit, n) => {
        return `${pre}${unit}${toSuperscript(n)}`;
      })
      // Negative powers written as kg-1, g-1, s-1, T-1, K-1
      .replace(/(^|[^A-Za-z])(kg|g|s|T|K|Hz)\s?-([1-9])(?![\d.])/g, (_, pre, unit, n) => {
        return `${pre}${unit}⁻${toSuperscript(n)}`;
      })
      // Degrees Celsius: "(C)" and "20C"
      .replace(/\(\s*C\s*\)/g, '(°C)')
      .replace(/(\d)\s?C\b/g, '$1 °C')
      // Square-bracket units: "T [K]" -> "T (K)"
      .replace(/\[([^\]]+)\]/g, '($1)')
  );
}

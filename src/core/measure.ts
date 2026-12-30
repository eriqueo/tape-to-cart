const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "¼": "1/4",
  "¾": "3/4",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

/** Rewrite phone-keyboard characters and spelled-out units as plain ' " and 1/2. */
function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[½¼¾⅛⅜⅝⅞]/g, (ch) => ` ${UNICODE_FRACTIONS[ch]}`)
    .replace(/⁄/g, "/")
    .replace(/[–—−]/g, "-")
    .replace(/[′’‘]/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/''/g, '"')
    .replace(/\s*(?:feet|foot|ft)\b\.?/g, "'")
    .replace(/\s*(?:inches|inch|in)\b\.?/g, '"')
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+(['"])/g, "$1")
    .trim();
}

/** "6", "6.5", "1/2", "6 1/2" or "6-1/2". Anything else is null. */
function parseQuantity(text: string): number | null {
  const s = text.trim();
  if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return Number(s);

  const m = /^(?:(\d+)(?:\s+|\s*-\s*))?(\d+)\/(\d+)$/.exec(s);
  if (!m) return null;
  const denominator = Number(m[3]);
  if (denominator === 0) return null;
  return Number(m[1] ?? 0) + Number(m[2]) / denominator;
}

function finiteOrNull(n: number | null): number | null {
  return n !== null && Number.isFinite(n) ? n : null;
}

/**
 * Read a tape measurement and return total inches, or null when it is blank or unreadable.
 *
 * With no unit, a plain number uses `defaultUnit`. A number with a fraction ("7 3/8", "3/8")
 * is always inches, because that is how a tape is read.
 */
export function parseMeasurement(raw: string, defaultUnit: "ft" | "in" = "ft"): number | null {
  const s = normalize(raw);
  if (s === "") return null;

  // Feet, then optional inches: 8' | 8'6 | 8' 6 1/2" | 8'-6"
  const feetMatch = /^([^'"]+)'(?:\s*-?\s*([^'"]+)"?)?$/.exec(s);
  if (feetMatch) {
    const feet = parseQuantity(feetMatch[1] ?? "");
    if (feet === null) return null;
    if (feetMatch[2] === undefined) return finiteOrNull(feet * 12);
    const inches = parseQuantity(feetMatch[2]);
    // 8.5' 6" is a typo, not a measurement.
    if (inches === null || !Number.isInteger(feet)) return null;
    return finiteOrNull(feet * 12 + inches);
  }

  const inchMatch = /^([^'"]+)"$/.exec(s);
  if (inchMatch) return finiteOrNull(parseQuantity(inchMatch[1] ?? ""));

  const bare = finiteOrNull(parseQuantity(s));
  if (bare === null) return null;
  return s.includes("/") || defaultUnit === "in" ? bare : finiteOrNull(bare * 12);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Format inches the way a tape reads: 8' 6 1/2", 7 7/16", 8', 0". Negatives show as 0". */
export function formatInches(totalInches: number, precision: 8 | 16 = 8): string {
  if (!Number.isFinite(totalInches) || totalInches <= 0) return '0"';

  // Round once in whole eighths/sixteenths so 8/8 and 12" carry on their own.
  const units = Math.round(totalInches * precision);
  const unitsPerFoot = 12 * precision;
  const feet = Math.floor(units / unitsPerFoot);
  const rest = units % unitsPerFoot;
  const inches = Math.floor(rest / precision);
  const numerator = rest % precision;

  const inchParts: string[] = [];
  if (inches > 0) inchParts.push(String(inches));
  if (numerator > 0) {
    const divisor = gcd(numerator, precision);
    inchParts.push(`${numerator / divisor}/${precision / divisor}`);
  }

  const parts: string[] = [];
  if (feet > 0) parts.push(`${feet}'`);
  if (inchParts.length > 0) parts.push(`${inchParts.join(" ")}"`);
  return parts.length > 0 ? parts.join(" ") : '0"';
}

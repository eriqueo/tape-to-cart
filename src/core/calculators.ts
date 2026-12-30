import { formatInches, parseMeasurement } from "./measure";
import type {
  CalcResult,
  ConcreteInput,
  DeckingInput,
  DumpsterInput,
  DumpsterPresetId,
  PriceInput,
  SidingInput,
  StairsInput,
  SurfaceRect,
  TileInput,
  ToolMeta,
} from "./types";

export const TOOLS: ToolMeta[] = [
  {
    id: "tile",
    name: "Tile & Floor",
    shortOutput: "Boxes",
    description: "Walls, floors, and showers minus openings",
  },
  {
    id: "decking",
    name: "Decking",
    shortOutput: "Boards",
    description: "5/4×6, composite, or lumber boards + fasteners",
  },
  {
    id: "siding",
    name: "Siding",
    shortOutput: "Squares & panels",
    description: "Exterior walls minus windows and doors",
  },
  {
    id: "concrete",
    name: "Concrete",
    shortOutput: "Bags & yards",
    description: "Slabs, pads, or post holes / sonotubes",
  },
  {
    id: "dumpster",
    name: "Dumpster",
    shortOutput: "Bin size (yd)",
    description: "Garage cleanouts, demo loads, or debris piles",
  },
  {
    id: "stairs",
    name: "Stairs",
    shortOutput: "Risers & stringers",
    description: "Rise, run, exact riser height, stringer length",
  },
  {
    id: "price",
    name: "Price & Crew",
    shortOutput: "Sell price & days",
    description: "Markup vs. margin sanity check + crew days",
  },
];

// ---------------------------------------------------------------------------
// Working examples each screen opens with
// ---------------------------------------------------------------------------

export const DEFAULT_TILE: TileInput = {
  surfaces: [{ id: "floor", label: "Bathroom floor", widthRaw: `8' 6"`, heightRaw: `5'` }],
  boxSqFt: 12,
  wastePct: 10,
};

export const DEFAULT_DECKING: DeckingInput = {
  lengthRaw: `16'`,
  widthRaw: `12'`,
  boardWidthIn: 5.5,
  gapIn: 0.125,
  boardLengthFt: 16,
  wastePct: 10,
};

export const DEFAULT_SIDING: SidingInput = {
  surfaces: [
    { id: "front", label: "Front wall", widthRaw: `24'`, heightRaw: `9'` },
    { id: "side", label: "Side wall", widthRaw: `16'`, heightRaw: `9'` },
    { id: "door", label: "Door", widthRaw: `3'`, heightRaw: `6' 8"`, subtract: true },
    { id: "window", label: "Window", widthRaw: `4'`, heightRaw: `3'`, subtract: true },
  ],
  unitCoverageSqFt: 32,
  unitLabel: "panels (4×8)",
  wastePct: 10,
};

export const DEFAULT_CONCRETE: ConcreteInput = {
  mode: "holes",
  lengthRaw: `10'`,
  widthRaw: `10'`,
  thicknessIn: 4,
  holeCount: 12,
  holeDiameterIn: 12,
  holeDepthRaw: `4'`,
  bagWeightLb: 80,
  wastePct: 10,
};

export const DEFAULT_DUMPSTER: DumpsterInput = {
  preset: "garage-2car",
  lengthRaw: `12'`,
  widthRaw: `10'`,
  heightRaw: `3'`,
  loadFactor: 1,
};

export const DEFAULT_STAIRS: StairsInput = {
  totalRiseRaw: `4' 2"`,
  targetRiserIn: 7.5,
  treadDepthIn: 11,
  stairWidthRaw: `36"`,
};

export const DEFAULT_PRICE: PriceInput = {
  materialCost: 4200,
  laborHours: 24,
  laborRate: 85,
  crewSize: 2,
  hoursPerDay: 8,
  mode: "markup",
  percent: 50,
};

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Form fields can hold NaN, Infinity or negatives while someone types. Those count as 0. */
function positive(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Round up to whole units to buy. The tolerance stops float noise from adding a unit:
 * 100 × 1.1 / 10 is 11.000000000000002, which is 11 boxes and not 12.
 */
function wholeUnits(n: number): number {
  return Math.ceil(n - 1e-9);
}

function fmt(n: number, maxDecimals = 1): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: maxDecimals });
}

function money(n: number): string {
  const cents = Math.round(n * 100) / 100;
  return cents.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(cents) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function count(n: number, singular: string, plural = `${singular}s`): string {
  return `${fmt(n)} ${n === 1 ? singular : plural}`;
}

function joinNotes(notes: string[]): { note?: string } {
  return notes.length > 0 ? { note: notes.join(" ") } : {};
}

/** What a screen shows until it has enough to work with. */
function emptyResult(headline: string, prompt: string, orderLabel: string, note?: string): CalcResult {
  return {
    headline,
    subline: prompt,
    metrics: [],
    mathLines: [],
    ...(note ? { note } : {}),
    orderSummary: `${orderLabel}: not enough measurements yet`,
  };
}

interface AreaTotal {
  grossSqFt: number;
  openingsSqFt: number;
  netSqFt: number;
  lines: string[];
  notes: string[];
}

function sumSurfaces(surfaces: SurfaceRect[]): AreaTotal {
  let grossSqFt = 0;
  let openingsSqFt = 0;
  const lines: string[] = [];
  const unread: string[] = [];

  for (const s of surfaces) {
    const label = s.label.trim() || (s.subtract ? "Opening" : "Surface");
    const widthIn = parseMeasurement(s.widthRaw);
    const heightIn = parseMeasurement(s.heightRaw);
    if (widthIn === null || heightIn === null) {
      // An untouched row is fine. A half-filled or unreadable one would quietly short the order.
      if (s.widthRaw.trim() !== "" || s.heightRaw.trim() !== "") unread.push(label);
      continue;
    }
    const sqFt = (widthIn * heightIn) / 144;
    if (s.subtract) openingsSqFt += sqFt;
    else grossSqFt += sqFt;
    const verb = s.subtract ? "Subtract " : "";
    lines.push(`${verb}${label}: ${formatInches(widthIn)} × ${formatInches(heightIn)} = ${fmt(sqFt, 2)} sq ft`);
  }

  const notes: string[] = [];
  if (unread.length > 0) notes.push(`Not counted, check the measurements: ${unread.join(", ")}.`);
  if (grossSqFt > 0 && openingsSqFt >= grossSqFt) {
    notes.push("Openings are as big as the surfaces, so there is nothing left to cover.");
  }
  return { grossSqFt, openingsSqFt, netSqFt: Math.max(0, grossSqFt - openingsSqFt), lines, notes };
}

function netAreaLine(area: AreaTotal): string {
  return area.openingsSqFt > 0
    ? `Net area: ${fmt(area.grossSqFt, 2)} − ${fmt(area.openingsSqFt, 2)} openings = ${fmt(area.netSqFt, 2)} sq ft`
    : `Net area: ${fmt(area.netSqFt, 2)} sq ft`;
}

// ---------------------------------------------------------------------------
// Tile
// ---------------------------------------------------------------------------

export function calcTile(input: TileInput): CalcResult {
  const area = sumSurfaces(input.surfaces);
  const boxSqFt = positive(input.boxSqFt);
  const wastePct = positive(input.wastePct);
  const { note } = joinNotes(area.notes);

  if (area.netSqFt === 0) return emptyResult("0 boxes", "Enter a width and height to get boxes", "Tile", note);
  if (boxSqFt === 0) return emptyResult("0 boxes", "Enter the sq ft per box (it's on the label)", "Tile", note);

  const wasteSqFt = area.netSqFt * (wastePct / 100);
  const neededSqFt = area.netSqFt + wasteSqFt;
  const boxes = wholeUnits(neededSqFt / boxSqFt);
  const purchasedSqFt = boxes * boxSqFt;
  const spareSqFt = Math.max(0, purchasedSqFt - neededSqFt);
  const headline = count(boxes, "box", "boxes");

  return {
    headline,
    subline: `${fmt(area.netSqFt)} sq ft + ${fmt(wastePct)}% waste · ${fmt(boxSqFt, 2)} sq ft per box`,
    metrics: [
      { label: "Net area", value: `${fmt(area.netSqFt)} sq ft` },
      { label: "Waste", value: `${fmt(wasteSqFt)} sq ft` },
      { label: "Purchased", value: `${fmt(purchasedSqFt)} sq ft` },
      { label: "Spare", value: `${fmt(spareSqFt)} sq ft` },
    ],
    mathLines: [
      ...area.lines,
      netAreaLine(area),
      `Add ${fmt(wastePct)}% waste: ${fmt(area.netSqFt, 2)} + ${fmt(wasteSqFt, 2)} = ${fmt(neededSqFt, 2)} sq ft`,
      `${fmt(neededSqFt, 2)} ÷ ${fmt(boxSqFt, 2)} sq ft per box = ${fmt(neededSqFt / boxSqFt, 2)}, round up to ${headline}`,
      `You buy ${fmt(purchasedSqFt, 2)} sq ft, which leaves ${fmt(spareSqFt, 2)} sq ft spare after waste`,
    ],
    ...joinNotes(area.notes),
    orderSummary: `Tile: ${headline} @ ${fmt(boxSqFt, 2)} sq ft/box (${fmt(area.netSqFt)} sq ft + ${fmt(wastePct)}% waste)`,
  };
}

// ---------------------------------------------------------------------------
// Decking
// ---------------------------------------------------------------------------

const JOIST_SPACING_IN = 16;
const SCREWS_PER_JOIST = 2;

export function calcDecking(input: DeckingInput): CalcResult {
  const lengthIn = parseMeasurement(input.lengthRaw) ?? 0;
  const widthIn = parseMeasurement(input.widthRaw) ?? 0;
  const boardWidthIn = positive(input.boardWidthIn);
  const boardLengthFt = positive(input.boardLengthFt);
  const gapIn = positive(input.gapIn);
  const wastePct = positive(input.wastePct);

  if (lengthIn === 0 || widthIn === 0) {
    return emptyResult("0 boards", "Enter the deck length and width", "Decking");
  }
  if (boardWidthIn === 0 || boardLengthFt === 0) {
    return emptyResult("0 boards", "Enter the board width and length", "Decking");
  }

  const lengthFt = lengthIn / 12;
  const pitchIn = boardWidthIn + gapIn;
  const rows = wholeUnits(widthIn / pitchIn);
  const linearFt = rows * lengthFt;
  const totalLinearFt = linearFt * (1 + wastePct / 100);
  const boards = wholeUnits(totalLinearFt / boardLengthFt);
  const joists = wholeUnits(lengthIn / JOIST_SPACING_IN) + 1;
  const screws = rows * joists * SCREWS_PER_JOIST;
  const headline = count(boards, "board");
  const stock = `${fmt(boardLengthFt, 2)}'`;

  // Boards that don't divide evenly into the run only work out if offcuts get used.
  const runsPerBoard = boardLengthFt / lengthFt;
  const boardsPerRun = lengthFt / boardLengthFt;
  const cutsCleanly = [runsPerBoard, boardsPerRun].some((r) => r >= 1 && Math.abs(r - Math.round(r)) < 1e-9);

  return {
    headline,
    subline: `${stock} boards · ${count(rows, "row")} · about ${fmt(screws)} screws`,
    metrics: [
      { label: "Deck area", value: `${fmt((lengthIn * widthIn) / 144)} sq ft` },
      { label: "Rows", value: fmt(rows) },
      { label: "Linear feet", value: `${fmt(totalLinearFt)} ft` },
      { label: "Screws", value: `~${fmt(screws)}` },
    ],
    mathLines: [
      `Each row covers ${fmt(boardWidthIn, 4)}" board + ${fmt(gapIn, 4)}" gap = ${fmt(pitchIn, 4)}"`,
      `${formatInches(widthIn)} wide ÷ ${fmt(pitchIn, 4)}" = ${fmt(widthIn / pitchIn, 2)}, round up to ${count(rows, "row")}`,
      `${count(rows, "row")} × ${formatInches(lengthIn)} long = ${fmt(linearFt)} linear ft`,
      `Add ${fmt(wastePct)}% waste = ${fmt(totalLinearFt)} linear ft`,
      `${fmt(totalLinearFt)} ÷ ${stock} boards = ${fmt(totalLinearFt / boardLengthFt, 2)}, round up to ${headline}`,
      `Screws: ${count(rows, "row")} × ${count(joists, "joist")} (16" on center) × ${SCREWS_PER_JOIST} = about ${fmt(screws)}`,
    ],
    ...(cutsCleanly
      ? {}
      : { note: `${stock} boards don't divide evenly into a ${formatInches(lengthIn)} run. This count reuses offcuts, with butt joints landing on joists.` }),
    orderSummary: `Decking: ${headline}, ${stock} long, ${fmt(boardWidthIn, 4)}" face + ~${fmt(screws)} screws (${formatInches(lengthIn)} × ${formatInches(widthIn)} deck, ${fmt(wastePct)}% waste)`,
  };
}

// ---------------------------------------------------------------------------
// Siding
// ---------------------------------------------------------------------------

/** "panels (4×8)" → "1 panel (4×8)" or "12 panels (4×8)". Unknown labels pass through as typed. */
function countLabel(n: number, label: string): string {
  const text = label.trim() || "pieces";
  const agreed = text.replace(/\b(panel|sheet|piece|plank|board|bundle|square)s?\b/i, n === 1 ? "$1" : "$1s");
  return `${fmt(n)} ${agreed}`;
}

export function calcSiding(input: SidingInput): CalcResult {
  const area = sumSurfaces(input.surfaces);
  const coverage = positive(input.unitCoverageSqFt);
  const wastePct = positive(input.wastePct);
  const none = countLabel(0, input.unitLabel);
  const { note } = joinNotes(area.notes);

  if (area.netSqFt === 0) return emptyResult(none, "Enter a wall width and height", "Siding", note);
  if (coverage === 0) return emptyResult(none, "Enter the sq ft each piece covers", "Siding", note);

  const totalSqFt = area.netSqFt * (1 + wastePct / 100);
  const squares = totalSqFt / 100;
  const pieces = wholeUnits(totalSqFt / coverage);
  const headline = countLabel(pieces, input.unitLabel);

  return {
    headline,
    subline: `${fmt(squares, 2)} squares · ${fmt(area.netSqFt)} sq ft + ${fmt(wastePct)}% waste`,
    metrics: [
      { label: "Squares", value: fmt(squares, 2) },
      { label: "Net wall", value: `${fmt(area.netSqFt)} sq ft` },
      { label: "Openings", value: `${fmt(area.openingsSqFt)} sq ft` },
      { label: "With waste", value: `${fmt(totalSqFt)} sq ft` },
    ],
    mathLines: [
      ...area.lines,
      netAreaLine(area),
      `Add ${fmt(wastePct)}% waste = ${fmt(totalSqFt, 2)} sq ft`,
      `${fmt(totalSqFt, 2)} ÷ 100 = ${fmt(squares, 2)} squares`,
      `${fmt(totalSqFt, 2)} ÷ ${fmt(coverage, 3)} sq ft each = ${fmt(totalSqFt / coverage, 2)}, round up to ${headline}`,
    ],
    ...joinNotes(area.notes),
    orderSummary: `Siding: ${headline} / ${fmt(squares, 2)} squares (${fmt(area.netSqFt)} sq ft net + ${fmt(wastePct)}% waste)`,
  };
}

// ---------------------------------------------------------------------------
// Concrete
// ---------------------------------------------------------------------------

const CU_IN_PER_CU_FT = 1728;
const CU_FT_PER_CU_YD = 27;

export function calcConcrete(input: ConcreteInput): CalcResult {
  const wastePct = positive(input.wastePct);
  let cuFt: number;
  let shape: string;
  let volumeLine: string;

  if (input.mode === "slab") {
    const lengthIn = parseMeasurement(input.lengthRaw) ?? 0;
    const widthIn = parseMeasurement(input.widthRaw) ?? 0;
    const thicknessIn = positive(input.thicknessIn);
    cuFt = (lengthIn * widthIn * thicknessIn) / CU_IN_PER_CU_FT;
    shape = `${formatInches(lengthIn)} × ${formatInches(widthIn)} slab, ${fmt(thicknessIn, 2)}" thick`;
    volumeLine = `${formatInches(lengthIn)} × ${formatInches(widthIn)} × ${fmt(thicknessIn, 2)}" = ${fmt(cuFt, 2)} cu ft`;
  } else {
    const holes = Math.floor(positive(input.holeCount));
    const diameterIn = positive(input.holeDiameterIn);
    const depthIn = parseMeasurement(input.holeDepthRaw) ?? 0;
    const cuFtPerHole = (Math.PI * (diameterIn / 2) ** 2 * depthIn) / CU_IN_PER_CU_FT;
    cuFt = holes * cuFtPerHole;
    shape = `${count(holes, "hole")} (${fmt(diameterIn, 2)}" × ${formatInches(depthIn)})`;
    volumeLine = `One hole, ${fmt(diameterIn, 2)}" across × ${formatInches(depthIn)} deep = ${fmt(cuFtPerHole, 2)} cu ft. × ${holes} = ${fmt(cuFt, 2)} cu ft`;
  }

  if (cuFt === 0) {
    const prompt =
      input.mode === "slab" ? "Enter length, width and thickness" : "Enter hole count, width and depth";
    return emptyResult(`0 bags (${input.bagWeightLb} lb)`, prompt, "Concrete");
  }

  const bagCuFt = input.bagWeightLb === 80 ? 0.6 : 0.45;
  const totalCuFt = cuFt * (1 + wastePct / 100);
  const cuYd = totalCuFt / CU_FT_PER_CU_YD;
  const bags = wholeUnits(totalCuFt / bagCuFt);
  const bagsBeforeWaste = wholeUnits(cuFt / bagCuFt);
  const pounds = bags * input.bagWeightLb;
  const headline = `${count(bags, "bag")} (${input.bagWeightLb} lb)`;
  const yards = `${cuYd.toFixed(2)} cu yd`;

  return {
    headline,
    subline: `${yards} · ${shape}`,
    metrics: [
      { label: "Before waste", value: count(bagsBeforeWaste, "bag") },
      { label: `With ${fmt(wastePct)}% waste`, value: count(bags, "bag") },
      { label: "Volume", value: `${fmt(totalCuFt)} cu ft` },
      { label: "Total weight", value: `${fmt(pounds)} lb` },
    ],
    mathLines: [
      volumeLine,
      `Add ${fmt(wastePct)}% waste = ${fmt(totalCuFt, 2)} cu ft`,
      `${fmt(totalCuFt, 2)} ÷ 27 = ${yards}`,
      `One ${input.bagWeightLb} lb bag makes about ${bagCuFt.toFixed(2)} cu ft`,
      `${fmt(totalCuFt, 2)} ÷ ${bagCuFt.toFixed(2)} = ${fmt(totalCuFt / bagCuFt, 2)}, round up to ${count(bags, "bag")}`,
    ],
    ...(cuYd >= 1
      ? { note: `That's ${fmt(pounds)} lb of bags to haul and mix. Get a ready-mix price for ${yards} before you load the truck.` }
      : {}),
    orderSummary: `Concrete: ${headline} or ${yards} ready-mix, ${shape}, ${fmt(wastePct)}% waste`,
  };
}

// ---------------------------------------------------------------------------
// Dumpster
// ---------------------------------------------------------------------------

const PICKUP_CU_YD = 2.5;
/** Loose deck debris (boards + framing): roughly one cubic yard per 20 sq ft of deck. */
const DECK_SQ_FT_PER_CU_YD = 20;
const DEFAULT_DECK_CU_YD = 12;

const PRESET_LOADS: Record<Exclude<DumpsterPresetId, "custom">, { label: string; cuYd: number }> = {
  "garage-1car": { label: "1-car garage cleanout", cuYd: 8 },
  "garage-2car": { label: "2-car garage cleanout", cuYd: 14 },
  "garage-packed": { label: "Packed garage cleanout", cuYd: 19 },
  "bath-gut": { label: "Bathroom gut", cuYd: 6 },
  "kitchen-gut": { label: "Kitchen gut", cuYd: 11 },
  "deck-demo": { label: "Deck demo", cuYd: DEFAULT_DECK_CU_YD },
  "roof-tearoff": { label: "Roof tear-off", cuYd: 14 },
};

function recommendBins(cuYd: number): { headline: string; capacityCuYd: number } {
  const single = [10, 15, 20, 30].find((size) => cuYd <= size + 1e-9);
  if (single !== undefined) return { headline: `${single}-yard dumpster`, capacityCuYd: single };
  const bins = wholeUnits(cuYd / 20);
  return { headline: `${bins === 2 ? "Two" : `${bins} ×`} 20-yard dumpsters`, capacityCuYd: bins * 20 };
}

/** The slider runs 0.5 to 2. A blank or broken value means "as listed". */
function clampLoadFactor(factor: number): number {
  return positive(factor) === 0 ? 1 : Math.min(2, Math.max(0.5, factor));
}

export function calcDumpster(input: DumpsterInput): CalcResult {
  const lengthIn = parseMeasurement(input.lengthRaw) ?? 0;
  const widthIn = parseMeasurement(input.widthRaw) ?? 0;
  const mathLines: string[] = [];
  const notes: string[] = [];
  let label: string;
  let cuYd: number;

  if (input.preset === "custom") {
    const heightIn = parseMeasurement(input.heightRaw) ?? 0;
    label = "Debris pile";
    cuYd = (lengthIn * widthIn * heightIn) / (CU_IN_PER_CU_FT * CU_FT_PER_CU_YD);
    if (cuYd === 0) {
      return emptyResult("0 cu yd", "Enter the pile length, width and height", "Dumpster");
    }
    mathLines.push(
      `Pile: ${formatInches(lengthIn)} × ${formatInches(widthIn)} × ${formatInches(heightIn)} ÷ 27 = ${fmt(cuYd)} cu yd`,
    );
  } else {
    const preset = PRESET_LOADS[input.preset];
    label = preset.label;
    cuYd = preset.cuYd;
    const deckSqFt = input.preset === "deck-demo" ? (lengthIn * widthIn) / 144 : 0;
    if (deckSqFt > 0) {
      cuYd = deckSqFt / DECK_SQ_FT_PER_CU_YD;
      mathLines.push(
        `${label}: ${fmt(deckSqFt)} sq ft ÷ ${DECK_SQ_FT_PER_CU_YD} sq ft per yard of loose debris = about ${fmt(cuYd)} cu yd`,
      );
    } else {
      mathLines.push(`${label}: typically about ${fmt(cuYd)} cu yd`);
    }
    const factor = clampLoadFactor(input.loadFactor);
    if (factor !== 1) {
      mathLines.push(`Adjusted for your load: ${fmt(cuYd)} × ${fmt(factor, 2)} = ${fmt(cuYd * factor)} cu yd`);
      cuYd *= factor;
    }
  }

  const { headline, capacityCuYd } = recommendBins(cuYd);
  const headroom = Math.max(0, capacityCuYd - cuYd);
  const pickups = wholeUnits(cuYd / PICKUP_CU_YD);
  mathLines.push(
    `Smallest fit: ${headline} (${capacityCuYd} cu yd), with ${fmt(headroom)} cu yd to spare`,
    `Pickup loads: ${fmt(cuYd)} ÷ ${PICKUP_CU_YD} cu yd per 8' bed = about ${count(pickups, "load")}`,
  );

  notes.push(
    headroom < capacityCuYd * 0.1
      ? `Tight fit: only about ${fmt(headroom)} cu yd of headroom. Go one size up if the pile might grow.`
      : `About ${fmt(headroom)} cu yd of headroom.`,
  );
  if (input.preset === "roof-tearoff") notes.push("Shingles are heavy. Ask the hauler for the weight limit.");

  return {
    headline,
    subline: `${label} · about ${fmt(cuYd)} cu yd`,
    metrics: [
      { label: "Debris", value: `~${fmt(cuYd)} cu yd` },
      { label: "Pickup loads", value: `~${fmt(pickups)}` },
      { label: "Headroom", value: `${fmt(headroom)} cu yd` },
    ],
    mathLines,
    ...joinNotes(notes),
    orderSummary: `Dumpster: ${headline} (${label.toLowerCase()}, ~${fmt(cuYd)} cu yd)`,
  };
}

// ---------------------------------------------------------------------------
// Stairs
// ---------------------------------------------------------------------------

const STRINGER_STOCK_FT = [8, 10, 12, 14, 16];
const STRINGER_SPACING_IN = 16;
const MAX_TYPICAL_RISER_IN = 7.75;
const STAIR_CODE_NOTE =
  'Confirm riser height (typically 7"–7 3/4" max) and tread depth against local building code.';

/** Total rise and stair width are read in inches when typed without a unit. */
export function calcStairs(input: StairsInput): CalcResult {
  const totalRiseIn = parseMeasurement(input.totalRiseRaw, "in") ?? 0;
  const stairWidthIn = parseMeasurement(input.stairWidthRaw, "in") ?? 0;
  const targetRiserIn = positive(input.targetRiserIn);
  const treadDepthIn = positive(input.treadDepthIn);

  if (totalRiseIn === 0 || stairWidthIn === 0) {
    return emptyResult("0 risers", "Enter the total rise and stair width", "Stairs", STAIR_CODE_NOTE);
  }
  if (targetRiserIn === 0 || treadDepthIn === 0) {
    return emptyResult("0 risers", "Enter a target riser height and tread depth", "Stairs", STAIR_CODE_NOTE);
  }

  const risers = Math.max(1, Math.round(totalRiseIn / targetRiserIn));
  const actualRiserIn = totalRiseIn / risers;
  const treads = Math.max(0, risers - 1);
  const totalRunIn = treads * treadDepthIn;
  const stringerIn = Math.hypot(totalRiseIn, totalRunIn);
  const stringerCount = Math.max(2, wholeUnits(stairWidthIn / STRINGER_SPACING_IN) + 1);
  const stockFt = STRINGER_STOCK_FT.find((ft) => stringerIn <= ft * 12 + 1e-9);
  const stock = stockFt === undefined ? "over 16', split with a landing or special-order" : `${stockFt}' 2×12`;

  const riser = formatInches(actualRiserIn, 16);
  const tooTall = actualRiserIn > MAX_TYPICAL_RISER_IN + 1e-9;
  const headline = `${count(risers, "riser")} @ ${riser}`;

  return {
    headline,
    subline: tooTall
      ? `Risers are over 7 3/4". Lower the target riser to add a step.`
      : `${count(treads, "tread")} · ${stringerCount} stringers (${stock})`,
    metrics: [
      { label: "Exact riser", value: riser },
      { label: "Treads", value: `${treads} @ ${formatInches(treadDepthIn, 16)}` },
      { label: "Total run", value: formatInches(totalRunIn) },
      { label: "Stringers", value: `${stringerCount} × ${stock}` },
    ],
    mathLines: [
      `${formatInches(totalRiseIn, 16)} rise ÷ ${formatInches(targetRiserIn, 16)} target = ${fmt(totalRiseIn / targetRiserIn, 2)}, use ${count(risers, "riser")}`,
      `${formatInches(totalRiseIn, 16)} ÷ ${risers} = ${fmt(actualRiserIn, 3)}", which is ${riser} on the tape`,
      `One fewer tread than risers: ${count(treads, "tread")} × ${formatInches(treadDepthIn, 16)} = ${formatInches(totalRunIn)} run`,
      `Stringer: diagonal of ${formatInches(totalRiseIn)} rise and ${formatInches(totalRunIn)} run = ${formatInches(stringerIn)} (${stock})`,
      `Stringers 16" apart across ${formatInches(stairWidthIn)} = ${stringerCount}`,
    ],
    note: STAIR_CODE_NOTE,
    orderSummary: `Stairs: ${stringerCount} stringers, ${stock} (${headline}, ${count(treads, "tread")} @ ${formatInches(treadDepthIn, 16)})`,
  };
}

// ---------------------------------------------------------------------------
// Price & crew
// ---------------------------------------------------------------------------

export function calcPrice(input: PriceInput): CalcResult {
  const materialCost = positive(input.materialCost);
  const laborHours = positive(input.laborHours);
  const laborRate = positive(input.laborRate);
  const crewSize = positive(input.crewSize);
  const hoursPerDay = positive(input.hoursPerDay);
  const percent = positive(input.percent);

  const laborCost = laborHours * laborRate;
  const totalCost = materialCost + laborCost;

  if (totalCost === 0) return emptyResult("$0", "Enter material cost or labor hours", "Price");
  if (input.mode === "margin" && percent >= 99) {
    return emptyResult("Check margin", "Margin has to be under 99%", "Price", "No price can reach a 100% margin. Did you mean markup?");
  }

  const sellPrice =
    input.mode === "markup" ? totalCost * (1 + percent / 100) : totalCost / (1 - percent / 100);
  const grossProfit = sellPrice - totalCost;
  const markupPct = input.mode === "markup" ? percent : (grossProfit / totalCost) * 100;
  const marginPct = input.mode === "margin" ? percent : (grossProfit / sellPrice) * 100;
  const crewDays = laborHours / Math.max(1, crewSize * hoursPerDay);

  const markup = `${fmt(markupPct)}% markup`;
  const margin = `${fmt(marginPct)}% margin`;
  const days = count(Math.round(crewDays * 10) / 10, "crew day");

  const mathLines = [
    `Labor: ${count(laborHours, "hour")} × ${money(laborRate)} = ${money(laborCost)}`,
    `Your cost: ${money(materialCost)} materials + ${money(laborCost)} labor = ${money(totalCost)}`,
    input.mode === "markup"
      ? `Sell price: ${money(totalCost)} + ${fmt(percent)}% = ${money(sellPrice)}`
      : `Sell price: ${money(totalCost)} ÷ (1 − ${fmt(percent)}%) = ${money(sellPrice)}`,
    `Margin: ${money(grossProfit)} profit ÷ ${money(sellPrice)} price = ${fmt(marginPct)}%`,
  ];
  if (input.mode === "markup" && percent > 0 && percent < 99) {
    mathLines.push(`To keep a true ${fmt(percent)}% margin, charge ${money(totalCost / (1 - percent / 100))}`);
  }
  mathLines.push(
    `Crew time: ${count(laborHours, "hour")} ÷ (${fmt(crewSize)} crew × ${fmt(hoursPerDay)} hours a day) = ${days}`,
  );

  return {
    headline: money(sellPrice),
    subline: `${input.mode === "markup" ? `${markup} is ${margin}` : `${margin} is ${markup}`} · ${money(grossProfit)} gross profit`,
    metrics: [
      { label: "Your cost", value: money(totalCost) },
      { label: "Markup", value: `${fmt(markupPct)}%` },
      { label: "Margin", value: `${fmt(marginPct)}%` },
      { label: "Crew days", value: fmt(crewDays) },
    ],
    mathLines,
    // Cost and margin stay out: this line gets texted to suppliers and customers.
    orderSummary: `Price: ${money(sellPrice)}, ${days} (${fmt(crewSize)}-person crew)`,
  };
}

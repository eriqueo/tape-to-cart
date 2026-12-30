export type ToolId =
  | "tile"
  | "decking"
  | "siding"
  | "concrete"
  | "dumpster"
  | "stairs"
  | "price";

export interface SurfaceRect {
  id: string;
  label: string;
  widthRaw: string;
  heightRaw: string;
  /** true = subtract opening (door/window/tub) from total */
  subtract?: boolean;
}

export interface TileInput {
  surfaces: SurfaceRect[];
  boxSqFt: number;
  wastePct: number;
}

export interface DeckingInput {
  lengthRaw: string;
  widthRaw: string;
  /** Actual board face width in inches (e.g. 5.5 for 5/4x6) */
  boardWidthIn: number;
  /** Gap between boards in inches (e.g. 0.125 or 0.1875) */
  gapIn: number;
  /** Stock board length in feet (12, 16, 20) */
  boardLengthFt: number;
  wastePct: number;
}

export interface SidingInput {
  surfaces: SurfaceRect[];
  /** Sq ft covered per panel/piece (e.g. 32 for 4x8 sheet, 6.875 for 12ft lap plank) */
  unitCoverageSqFt: number;
  unitLabel: string;
  wastePct: number;
}

export type ConcreteMode = "slab" | "holes";

export interface ConcreteInput {
  mode: ConcreteMode;
  /** Slab dimensions */
  lengthRaw: string;
  widthRaw: string;
  thicknessIn: number;
  /** Post holes / Sonotubes */
  holeCount: number;
  holeDiameterIn: number;
  holeDepthRaw: string;
  bagWeightLb: 60 | 80;
  wastePct: number;
}

export type DumpsterPresetId =
  | "garage-1car"
  | "garage-2car"
  | "garage-packed"
  | "bath-gut"
  | "kitchen-gut"
  | "deck-demo"
  | "roof-tearoff"
  | "custom";

export interface DumpsterInput {
  preset: DumpsterPresetId;
  /** Used for custom pile L x W x H or deck sq ft / roof squares */
  lengthRaw: string;
  widthRaw: string;
  heightRaw: string;
  /** Optional scale multiplier (0.5..2.0) for preset loads */
  loadFactor: number;
}

export interface StairsInput {
  totalRiseRaw: string;
  targetRiserIn: number;
  treadDepthIn: number;
  stairWidthRaw: string;
}

export type PriceMode = "markup" | "margin";

export interface PriceInput {
  materialCost: number;
  laborHours: number;
  laborRate: number;
  crewSize: number;
  hoursPerDay: number;
  mode: PriceMode;
  /** Markup % or Margin % depending on mode */
  percent: number;
}

export interface CalcResult {
  /** Giant headline answer, e.g. "4 boxes" or "63 bags (80 lb)" */
  headline: string;
  /** Secondary line directly below headline, e.g. "1.4 cubic yards · 80 lb bags" */
  subline: string;
  /** 2-4 crisp key/value pills shown under the headline */
  metrics: Array<{ label: string; value: string }>;
  /** Step-by-step plain-English math lines for "Show math" */
  mathLines: string[];
  /** Optional callout/caution note (e.g. "Confirm local building code") */
  note?: string;
  /** Clean 1-line summary for Job List & JobTread/SMS handoff */
  orderSummary: string;
}

export interface JobListItem {
  id: string;
  toolId: ToolId;
  roomLabel: string;
  headline: string;
  orderSummary: string;
  detailLine: string;
  createdAt: number;
}

export interface ToolMeta {
  id: ToolId;
  name: string;
  shortOutput: string;
  description: string;
}

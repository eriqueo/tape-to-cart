import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONCRETE,
  DEFAULT_DECKING,
  DEFAULT_DUMPSTER,
  DEFAULT_PRICE,
  DEFAULT_SIDING,
  DEFAULT_STAIRS,
  DEFAULT_TILE,
  TOOLS,
  calcConcrete,
  calcDecking,
  calcDumpster,
  calcPrice,
  calcSiding,
  calcStairs,
  calcTile,
  decodeJobShare,
  encodeJobShare,
  formatInches,
  formatJobListText,
  parseMeasurement,
} from "../src/core";
import type { CalcResult, JobListItem } from "../src/core";

function metric(result: CalcResult, label: string): string | undefined {
  return result.metrics.find((m) => m.label === label)?.value;
}

describe("parseMeasurement", () => {
  it.each([
    [`8' 6 1/2"`, 102.5],
    [`8'6 1/2"`, 102.5],
    [`8' 6-1/2"`, 102.5],
    [`8'-6 1/2"`, 102.5],
    [`8'6"`, 102],
    [`8' 6`, 102],
    [`8'`, 96],
    [`8' 1/2"`, 96.5],
    [`0' 6"`, 6],
    [`12"`, 12],
    [`7 3/8"`, 7.375],
    [`7-3/8"`, 7.375],
    [`1/2"`, 0.5],
    [`8.5'`, 102],
    [`8 1/2'`, 102],
    [`102.5"`, 102.5],
    [`.5"`, 0.5],
    [`  8'  6"  `, 102],
  ])("reads %s as %s inches", (raw, inches) => {
    expect(parseMeasurement(raw)).toBe(inches);
    expect(parseMeasurement(raw, "in")).toBe(inches);
  });

  it.each([
    [`8′ 6 1/2″`, 102.5],
    [`8’ 6 1/2”`, 102.5],
    [`8‘ 6“`, 102],
    [`8' 6½"`, 102.5],
    [`¾"`, 0.75],
    [`8' 6''`, 102],
    [`8 ft 6 in`, 102],
    [`8ft`, 96],
    [`6 inches`, 6],
  ])("reads phone and spelled-out form %s as %s inches", (raw, inches) => {
    expect(parseMeasurement(raw)).toBe(inches);
  });

  it("uses the default unit for a bare number", () => {
    expect(parseMeasurement("8")).toBe(96);
    expect(parseMeasurement("8.5")).toBe(102);
    expect(parseMeasurement("8", "in")).toBe(8);
    expect(parseMeasurement("8.5", "in")).toBe(8.5);
    expect(parseMeasurement("0")).toBe(0);
  });

  it("always reads a bare fraction as inches", () => {
    expect(parseMeasurement("3/8")).toBe(0.375);
    expect(parseMeasurement("3/8", "in")).toBe(0.375);
    expect(parseMeasurement("7 3/8")).toBe(7.375);
  });

  it.each(["", "   ", "abc", "-5", `-5'`, "1/0", `8' abc`, `8'"`, `'`, `"`, "8 6", `6" 8'`, "1e5", "8..5", `8.5' 6"`, `8' 6" 2`, "9".repeat(400)])(
    "rejects %j",
    (raw) => {
      expect(parseMeasurement(raw)).toBeNull();
    },
  );
});

describe("formatInches", () => {
  it.each([
    [102.5, `8' 6 1/2"`],
    [96, `8'`],
    [96.5, `8' 1/2"`],
    [12, `1'`],
    [11, `11"`],
    [0.75, `3/4"`],
    [0, `0"`],
    [7.99, `8"`],
    [11.99, `1'`],
    [95.99, `8'`],
    [0.01, `0"`],
    [-3, `0"`],
    [Number.NaN, `0"`],
  ])("formats %s as %s", (inches, text) => {
    expect(formatInches(inches)).toBe(text);
  });

  it("uses sixteenths when asked", () => {
    expect(formatInches(7.4375, 16)).toBe(`7 7/16"`);
    expect(formatInches(7.5, 16)).toBe(`7 1/2"`);
    expect(formatInches(11.98, 16)).toBe(`1'`);
  });

  it("round-trips every sixteenth up to 10 feet", () => {
    for (let n = 0; n <= 120 * 16; n++) {
      expect(parseMeasurement(formatInches(n / 16, 16))).toBe(n / 16);
    }
  });
});

describe("calcTile", () => {
  it("opens on the 8'6\" × 5' bathroom floor: 42.5 sq ft, 46.75 with waste, 4 boxes", () => {
    const r = calcTile(DEFAULT_TILE);
    expect(r.headline).toBe("4 boxes");
    expect(metric(r, "Net area")).toBe("42.5 sq ft");
    expect(metric(r, "Waste")).toBe("4.3 sq ft");
    expect(metric(r, "Purchased")).toBe("48 sq ft");
    expect(metric(r, "Spare")).toBe("1.3 sq ft");
    expect(r.note).toBeUndefined();
  });

  it("subtracts openings: 80 − 20 = 60 sq ft, 6 boxes of 10", () => {
    const r = calcTile({
      surfaces: [
        { id: "a", label: "Wall", widthRaw: "10", heightRaw: "8" },
        { id: "b", label: "Window", widthRaw: "5", heightRaw: "4", subtract: true },
      ],
      boxSqFt: 10,
      wastePct: 0,
    });
    expect(r.headline).toBe("6 boxes");
    expect(r.mathLines).toContain("Net area: 80 − 20 openings = 60 sq ft");
  });

  it("does not buy an extra box from float noise: 100 sq ft + 10% ÷ 10 = 11", () => {
    const surfaces = [{ id: "a", label: "Floor", widthRaw: "10", heightRaw: "10" }];
    expect(calcTile({ surfaces, boxSqFt: 10, wastePct: 10 }).headline).toBe("11 boxes");
  });

  it("uses the singular for one box", () => {
    const surfaces = [{ id: "a", label: "Floor", widthRaw: "2", heightRaw: "2" }];
    expect(calcTile({ surfaces, boxSqFt: 10, wastePct: 0 }).headline).toBe("1 box");
  });

  it("never goes below zero when openings beat surfaces", () => {
    const r = calcTile({
      surfaces: [
        { id: "a", label: "Wall", widthRaw: "2", heightRaw: "2" },
        { id: "b", label: "Door", widthRaw: "3", heightRaw: "7", subtract: true },
      ],
      boxSqFt: 10,
      wastePct: 10,
    });
    expect(r.headline).toBe("0 boxes");
    expect(r.note).toContain("nothing left to cover");
  });

  it("names a row it could not read instead of silently shorting the order", () => {
    const r = calcTile({
      ...DEFAULT_TILE,
      surfaces: [
        ...DEFAULT_TILE.surfaces,
        { id: "x", label: "Shower wall", widthRaw: "5'", heightRaw: "8 8" },
        { id: "y", label: "Untouched", widthRaw: "", heightRaw: "" },
      ],
    });
    expect(r.headline).toBe("4 boxes");
    expect(r.note).toContain("Shower wall");
    expect(r.note).not.toContain("Untouched");
  });

  it("handles no surfaces and a zero box size", () => {
    expect(calcTile({ ...DEFAULT_TILE, surfaces: [] }).headline).toBe("0 boxes");
    expect(calcTile({ ...DEFAULT_TILE, boxSqFt: 0 }).headline).toBe("0 boxes");
  });
});

describe("calcDecking", () => {
  it("16' × 12' deck: 144 ÷ 5.625 = 26 rows, 416 ft, 457.6 with waste, 29 boards", () => {
    const r = calcDecking(DEFAULT_DECKING);
    expect(r.headline).toBe("29 boards");
    expect(metric(r, "Rows")).toBe("26");
    expect(metric(r, "Linear feet")).toBe("457.6 ft");
    // 192" ÷ 16 = 12 spaces = 13 joists; 26 × 13 × 2
    expect(metric(r, "Screws")).toBe("~676");
    expect(r.note).toBeUndefined();
  });

  it("flags the offcut assumption when boards don't divide into the run", () => {
    expect(calcDecking({ ...DEFAULT_DECKING, lengthRaw: "10'" }).note).toContain("offcuts");
    expect(calcDecking({ ...DEFAULT_DECKING, lengthRaw: "8'" }).note).toBeUndefined();
    expect(calcDecking({ ...DEFAULT_DECKING, lengthRaw: "32'" }).note).toBeUndefined();
  });

  it("handles blank and zero input", () => {
    expect(calcDecking({ ...DEFAULT_DECKING, lengthRaw: "" }).headline).toBe("0 boards");
    expect(calcDecking({ ...DEFAULT_DECKING, boardLengthFt: 0 }).headline).toBe("0 boards");
    expect(calcDecking({ ...DEFAULT_DECKING, boardWidthIn: 0, gapIn: 0 }).headline).toBe("0 boards");
  });
});

describe("calcSiding", () => {
  it("216 + 144 − 20 − 12 = 328 sq ft, 360.8 with waste, 3.61 squares, 12 panels", () => {
    const r = calcSiding(DEFAULT_SIDING);
    expect(r.headline).toBe("12 panels (4×8)");
    expect(metric(r, "Squares")).toBe("3.61");
    expect(metric(r, "Net wall")).toBe("328 sq ft");
    expect(metric(r, "Openings")).toBe("32 sq ft");
    expect(metric(r, "With waste")).toBe("360.8 sq ft");
  });

  it("agrees the unit label with the count", () => {
    const surfaces = [{ id: "a", label: "Wall", widthRaw: "4", heightRaw: "8" }];
    const one = calcSiding({ surfaces, unitCoverageSqFt: 32, unitLabel: "4×8 sheets", wastePct: 0 });
    expect(one.headline).toBe("1 4×8 sheet");
    const five = calcSiding({ surfaces, unitCoverageSqFt: 6.875, unitLabel: "12' lap plank", wastePct: 0 });
    expect(five.headline).toBe("5 12' lap planks");
    const squares = calcSiding({ ...DEFAULT_SIDING, unitCoverageSqFt: 100, unitLabel: "square" });
    expect(squares.headline).toBe("4 squares");
  });

  it("handles no walls and zero coverage", () => {
    expect(calcSiding({ ...DEFAULT_SIDING, surfaces: [] }).headline).toBe("0 panels (4×8)");
    expect(calcSiding({ ...DEFAULT_SIDING, unitCoverageSqFt: 0 }).headline).toBe("0 panels (4×8)");
  });
});

describe("calcConcrete", () => {
  it("12 sonotubes, 12\" × 4', no waste: 12π = 37.7 cu ft ÷ 0.60 = 63 bags, 1.40 cu yd", () => {
    const r = calcConcrete({ ...DEFAULT_CONCRETE, wastePct: 0 });
    expect(r.headline).toBe("63 bags (80 lb)");
    expect(r.subline).toBe(`1.40 cu yd · 12 holes (12" × 4')`);
  });

  it("with 10% waste: 41.47 cu ft ÷ 0.60 = 69.1, which rounds up to 70 bags", () => {
    const r = calcConcrete(DEFAULT_CONCRETE);
    expect(r.headline).toBe("70 bags (80 lb)");
    expect(metric(r, "Before waste")).toBe("63 bags");
    expect(metric(r, "Total weight")).toBe("5,600 lb");
    expect(r.note).toContain("ready-mix");
  });

  it("10' × 10' × 4\" slab: 33.33 cu ft, 1.23 cu yd, 56 × 80 lb or 75 × 60 lb", () => {
    const slab = { ...DEFAULT_CONCRETE, mode: "slab" as const, wastePct: 0 };
    expect(calcConcrete(slab).headline).toBe("56 bags (80 lb)");
    expect(calcConcrete(slab).subline).toContain("1.23 cu yd");
    expect(calcConcrete({ ...slab, bagWeightLb: 60 }).headline).toBe("75 bags (60 lb)");
  });

  it("handles blank and zero input", () => {
    expect(calcConcrete({ ...DEFAULT_CONCRETE, holeCount: 0 }).headline).toBe("0 bags (80 lb)");
    expect(calcConcrete({ ...DEFAULT_CONCRETE, holeDepthRaw: "" }).headline).toBe("0 bags (80 lb)");
    expect(calcConcrete({ ...DEFAULT_CONCRETE, mode: "slab", lengthRaw: "" }).headline).toBe("0 bags (80 lb)");
  });
});

describe("calcDumpster", () => {
  it("2-car garage: 14 cu yd, 15-yard dumpster, 6 pickup loads", () => {
    const r = calcDumpster(DEFAULT_DUMPSTER);
    expect(r.headline).toBe("15-yard dumpster");
    expect(metric(r, "Pickup loads")).toBe("~6");
    expect(metric(r, "Headroom")).toBe("1 cu yd");
    expect(r.note).toContain("Tight fit");
  });

  it.each([
    ["garage-1car", "10-yard dumpster"],
    ["garage-packed", "20-yard dumpster"],
    ["bath-gut", "10-yard dumpster"],
    ["kitchen-gut", "15-yard dumpster"],
    ["roof-tearoff", "15-yard dumpster"],
  ] as const)("%s → %s", (preset, headline) => {
    expect(calcDumpster({ ...DEFAULT_DUMPSTER, preset }).headline).toBe(headline);
  });

  // 27 sq ft of footprint makes the height in feet equal the cubic yards.
  it.each([
    ["10'", "10-yard dumpster"],
    [`10' 1"`, "15-yard dumpster"],
    ["15'", "15-yard dumpster"],
    ["20'", "20-yard dumpster"],
    ["30'", "30-yard dumpster"],
    ["31'", "Two 20-yard dumpsters"],
    ["40'", "Two 20-yard dumpsters"],
    ["41'", "3 × 20-yard dumpsters"],
  ])("custom pile 9' × 3' × %s → %s", (heightRaw, headline) => {
    const r = calcDumpster({ preset: "custom", lengthRaw: "9'", widthRaw: "3'", heightRaw, loadFactor: 1 });
    expect(r.headline).toBe(headline);
  });

  it("scales presets by load factor but never a measured pile", () => {
    expect(calcDumpster({ ...DEFAULT_DUMPSTER, loadFactor: 2 }).headline).toBe("30-yard dumpster");
    expect(calcDumpster({ ...DEFAULT_DUMPSTER, loadFactor: Number.NaN }).headline).toBe("15-yard dumpster");
    const pile = { ...DEFAULT_DUMPSTER, preset: "custom" as const };
    expect(calcDumpster({ ...pile, loadFactor: 2 })).toEqual(calcDumpster(pile));
  });

  it("sizes a deck demo from its area, or 12 cu yd when blank", () => {
    const deck = { ...DEFAULT_DUMPSTER, preset: "deck-demo" as const };
    expect(metric(calcDumpster({ ...deck, lengthRaw: "20'", widthRaw: "16'" }), "Debris")).toBe("~16 cu yd");
    expect(metric(calcDumpster({ ...deck, lengthRaw: "", widthRaw: "" }), "Debris")).toBe("~12 cu yd");
  });

  it("asks for dimensions on a blank custom pile", () => {
    const r = calcDumpster({ preset: "custom", lengthRaw: "", widthRaw: "", heightRaw: "", loadFactor: 1 });
    expect(r.headline).toBe("0 cu yd");
  });
});

describe("calcStairs", () => {
  it("50\" rise: 7 risers @ 7.143\" (7 1/8\"), 6 treads, 66\" run, 82.8\" stringer, 4 × 8' 2×12", () => {
    const r = calcStairs(DEFAULT_STAIRS);
    expect(r.headline).toBe(`7 risers @ 7 1/8"`);
    expect(metric(r, "Treads")).toBe(`6 @ 11"`);
    expect(metric(r, "Total run")).toBe(`5' 6"`);
    expect(metric(r, "Stringers")).toBe("4 × 8' 2×12");
    expect(r.mathLines.join("\n")).toContain(`6' 10 3/4"`);
    expect(r.note).toBe(
      'Confirm riser height (typically 7"–7 3/4" max) and tread depth against local building code.',
    );
  });

  it("108\" rise typed bare: 14 risers @ 7 11/16\" (7.714), 13 treads, 16' stock", () => {
    // run 13 × 10 = 130; √(108² + 130²) = 169.0" = 14' 1", so 16' stock
    const r = calcStairs({ totalRiseRaw: "108", targetRiserIn: 7.5, treadDepthIn: 10, stairWidthRaw: "36" });
    expect(r.headline).toBe(`14 risers @ 7 11/16"`);
    expect(metric(r, "Stringers")).toBe("4 × 16' 2×12");
  });

  it("warns when rounding leaves risers over 7 3/4\"", () => {
    // 26 ÷ 7.5 = 3.47 → 3 risers @ 8.67"
    const r = calcStairs({ ...DEFAULT_STAIRS, totalRiseRaw: `26"` });
    expect(r.headline).toBe(`3 risers @ 8 11/16"`);
    expect(r.subline).toContain(`over 7 3/4"`);
  });

  it("handles one step, long stairs and narrow stairs", () => {
    const one = calcStairs({ ...DEFAULT_STAIRS, totalRiseRaw: `7"`, stairWidthRaw: `12"` });
    expect(one.headline).toBe(`1 riser @ 7"`);
    expect(metric(one, "Total run")).toBe(`0"`);
    expect(metric(one, "Stringers")).toBe("2 × 8' 2×12");
    expect(metric(calcStairs({ ...DEFAULT_STAIRS, totalRiseRaw: "14'" }), "Stringers")).toContain("over 16'");
  });

  it("keeps the code note on blank and zero input", () => {
    for (const patch of [{ totalRiseRaw: "" }, { stairWidthRaw: "" }, { targetRiserIn: 0 }, { treadDepthIn: 0 }]) {
      const r = calcStairs({ ...DEFAULT_STAIRS, ...patch });
      expect(r.headline).toBe("0 risers");
      expect(r.note).toContain("local building code");
    }
  });
});

describe("calcPrice", () => {
  it("$4,200 + 24 × $85 = $6,240; 50% markup sells at $9,360 and is only 33.3% margin", () => {
    const r = calcPrice(DEFAULT_PRICE);
    expect(r.headline).toBe("$9,360");
    expect(r.subline).toBe("50% markup is 33.3% margin · $3,120 gross profit");
    expect(metric(r, "Crew days")).toBe("1.5");
    expect(r.mathLines).toContain("To keep a true 50% margin, charge $12,480");
  });

  it("50% margin is 100% markup: $6,240 ÷ 0.5 = $12,480", () => {
    const r = calcPrice({ ...DEFAULT_PRICE, mode: "margin" });
    expect(r.headline).toBe("$12,480");
    expect(r.subline).toBe("50% margin is 100% markup · $6,240 gross profit");
  });

  it("refuses an impossible margin", () => {
    for (const percent of [99, 100, 150]) {
      const r = calcPrice({ ...DEFAULT_PRICE, mode: "margin", percent });
      expect(r.headline).toBe("Check margin");
    }
  });

  it("handles zero cost, zero crew and 0%", () => {
    expect(calcPrice({ ...DEFAULT_PRICE, materialCost: 0, laborHours: 0 }).headline).toBe("$0");
    expect(metric(calcPrice({ ...DEFAULT_PRICE, crewSize: 0 }), "Crew days")).toBe("24");
    expect(calcPrice({ ...DEFAULT_PRICE, percent: 0 }).subline).toBe(
      "0% markup is 0% margin · $0 gross profit",
    );
  });

  it("keeps cost and margin out of the line that gets texted", () => {
    const { orderSummary } = calcPrice(DEFAULT_PRICE);
    expect(orderSummary).toBe("Price: $9,360, 1.5 crew days (2-person crew)");
  });
});

describe("every calculator", () => {
  it("lists all seven tools once", () => {
    expect(TOOLS.map((t) => t.id)).toEqual([
      "tile", "decking", "siding", "concrete", "dumpster", "stairs", "price",
    ]);
  });

  it("never shows NaN or Infinity when number fields are broken", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -5, 0]) {
      const results = [
        calcTile({ ...DEFAULT_TILE, boxSqFt: bad, wastePct: bad }),
        calcTile({ ...DEFAULT_TILE, wastePct: bad }),
        calcDecking({ ...DEFAULT_DECKING, gapIn: bad, wastePct: bad }),
        calcDecking({ ...DEFAULT_DECKING, boardWidthIn: bad, boardLengthFt: bad }),
        calcSiding({ ...DEFAULT_SIDING, unitCoverageSqFt: bad, wastePct: bad }),
        calcConcrete({ ...DEFAULT_CONCRETE, holeCount: bad }),
        calcConcrete({ ...DEFAULT_CONCRETE, mode: "slab", thicknessIn: bad, wastePct: bad }),
        calcDumpster({ ...DEFAULT_DUMPSTER, loadFactor: bad }),
        calcStairs({ ...DEFAULT_STAIRS, targetRiserIn: bad, treadDepthIn: bad }),
        calcPrice({ ...DEFAULT_PRICE, laborHours: bad, crewSize: bad, hoursPerDay: bad, percent: bad }),
      ];
      for (const r of results) expect(JSON.stringify(r)).not.toMatch(/NaN|Infinity|∞|undefined/);
    }
  });
});

describe("job list", () => {
  const items: JobListItem[] = [
    {
      id: "1",
      toolId: "tile",
      roomLabel: "Master bath",
      headline: "4 boxes",
      orderSummary: "Tile: 4 boxes @ 12 sq ft/box",
      detailLine: `8' 6" × 5' floor`,
      createdAt: 1767052800000,
    },
    {
      id: "2",
      toolId: "concrete",
      roomLabel: "",
      headline: "63 bags (80 lb)",
      orderSummary: "Concrete: 63 bags (80 lb)",
      detailLine: "",
      createdAt: 1767052800001,
    },
  ];

  it("formats plain text to paste", () => {
    expect(formatJobListText("Smith remodel", items)).toBe(
      [
        "Smith remodel",
        "",
        "- Master bath: Tile: 4 boxes @ 12 sq ft/box",
        `  8' 6" × 5' floor`,
        "- Concrete: 63 bags (80 lb)",
      ].join("\n"),
    );
    expect(formatJobListText(" ", [])).toBe("Job list\n\nNothing on the list yet.");
  });

  it("round-trips through a URL-safe hash, including emoji and accents", () => {
    const jobName = `Peña's café 🔨 5′ × 8″ ???>>>`;
    const hash = encodeJobShare(jobName, items);
    expect(hash).toMatch(/^#tc1-[A-Za-z0-9_-]+$/);
    expect(decodeJobShare(hash)).toEqual({ jobName, items });
    expect(decodeJobShare(hash.slice(1))).toEqual({ jobName, items });
    expect(decodeJobShare(encodeJobShare("", []))).toEqual({ jobName: "", items: [] });
  });

  it("returns null for damaged or foreign hashes", () => {
    const good = encodeJobShare("Smith", items);
    const pack = (value: unknown) => `#tc1-${btoa(JSON.stringify(value)).replace(/=+$/, "")}`;
    const bad = [
      "", "#", "#tc1-", "#tc1-!!!", "#tc2-abcd", "#about",
      good.slice(0, -10),
      "#tc1-_w", // a lone 0xFF byte, not valid UTF-8
      pack(null), pack({}), pack(["Smith"]), pack([1, []]), pack(["Smith", {}]), pack(["Smith", [null]]),
      pack(["Smith", [["1", "plumbing", "", "", "", "", 1]]]),
      pack(["Smith", [["1", "tile", "", "", "", "", "now"]]]),
    ];
    for (const hash of bad) expect(decodeJobShare(hash), hash).toBeNull();
  });
});

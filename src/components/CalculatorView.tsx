import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Minus, Plus, Ruler, Trash2, X } from "lucide-react";
import {
  DEFAULT_CONCRETE, DEFAULT_DECKING, DEFAULT_DUMPSTER, DEFAULT_PRICE,
  DEFAULT_SIDING, DEFAULT_STAIRS, DEFAULT_TILE, TOOLS,
  calcConcrete, calcDecking, calcDumpster, calcPrice, calcSiding, calcStairs, calcTile,
  parseMeasurement,
} from "../core";
import type {
  CalcResult, ConcreteInput, DeckingInput, DumpsterInput, DumpsterPresetId,
  JobListItem, PriceInput, SidingInput, StairsInput, SurfaceRect, TileInput, ToolId,
} from "../core/types";
import { TapeKeypad } from "./TapeKeypad";

interface CalculatorProps {
  toolId: ToolId;
  onAddToJobList: (item: Omit<JobListItem, "id" | "createdAt">) => void;
}

type FieldProps<T> = {
  label: string;
  value: T;
  onChange: (value: T) => void;
};

function Choices<T extends string | number>({
  label, options, value, onChange, cards,
}: FieldProps<T> & { options: [T, string][]; cards?: boolean }) {
  return (
    <div role="group" aria-label={label}>
      <div className="tc-label">{label}</div>
      <div className={cards ? "tc-cards" : "tc-options"}>
        {options.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Waste(props: Omit<FieldProps<number>, "label">) {
  return <Choices {...props} label="Waste allowance" options={[5, 10, 15, 20].map(n => [n, n + "%"])} />;
}

function NumberField({ label, value, onChange, count, min = 0, max }: FieldProps<number> & {
  count?: boolean;
  min?: number;
  max?: number;
}) {
  const valid = Number.isFinite(value) && value >= min && (max == null || value <= max)
    && (!count || Number.isInteger(value));
  return (
    <label className="tc-label">
      {label}
      <input
        type="number" min={min} max={max} step={count ? 1 : "any"}
        inputMode={count ? "numeric" : "decimal"}
        value={Number.isFinite(value) ? value : ""}
        onChange={event => onChange(event.target.valueAsNumber)}
        onFocus={event => event.target.select()} aria-invalid={!valid}
      />
      {!valid && <span className="tc-error">{count ? "Enter a whole number" : "Enter a number"} {max == null ? "≥ " + min : "from " + min + " to " + max}</span>}
    </label>
  );
}

function TapeField({ label, value, onChange, unit = "ft", area }: FieldProps<string> & {
  unit?: "ft" | "in";
  area?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [touched, setTouched] = useState(false);
  const [next, setNext] = useState<HTMLInputElement>();
  const invalid = (value !== "" || touched) && (parseMeasurement(value, unit) ?? 0) <= 0;
  const name = area ? area + " · " + label : label;

  useLayoutEffect(() => {
    const input = ref.current;
    if (!editing || !input) return;
    const form = input.closest(".tc-calculator");
    const dock = form?.querySelector(".tc-pad");
    const answer = form?.querySelector(".tc-answer");
    if (!form || !dock || !answer) return;
    const fields = Array.from(form.querySelectorAll<HTMLInputElement>("[data-tape]"));
    setNext(fields[fields.indexOf(input) + 1]);
    function reveal() {
      if (!input || !dock || !answer) return;
      const bounds = input.getBoundingClientRect();
      const top = Math.max(answer.getBoundingClientRect().bottom,
        document.querySelector(".t2c-header")?.getBoundingClientRect().bottom ?? 0);
      const bottom = window.innerHeight - dock.clientHeight;
      if (bounds.bottom > bottom - 10 || bounds.top < top + 30) {
        window.scrollBy(0, bounds.top - (top + bottom - bounds.height) / 2);
      }
    }
    const observer = new ResizeObserver(reveal);
    observer.observe(dock);
    observer.observe(answer);
    reveal();
    return () => observer.disconnect();
  }, [editing]);

  return (
    <div className="tc-field">
      <label className="tc-label">
        {label} <small>({unit})</small>
        <span className="tc-measure">
          <input
            ref={ref} data-tape="" autoComplete="off" spellCheck={false} inputMode="none"
            aria-label={name} value={value} aria-invalid={invalid}
            placeholder={unit === "ft" ? "8' 6″" : "4″"}
            onChange={event => onChange(event.target.value)}
            onFocus={event => { event.target.select(); setEditing(true); }}
            onBlur={() => { setEditing(false); setTouched(true); }}
            onKeyDown={event => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (next) next.focus();
                else event.currentTarget.blur();
              }
              if (event.key === "Escape") event.currentTarget.blur();
            }}
          />
          <Ruler aria-hidden size={17} />
        </span>
      </label>
      {invalid && <span className="tc-error">Enter a positive length</span>}
      {editing && (
        <TapeKeypad
          fieldLabel={name} value={value} onChange={onChange}
          onNext={next ? () => next.focus({ preventScroll: true }) : undefined}
          onClose={() => ref.current?.blur()}
        />
      )}
    </div>
  );
}

function Surfaces({ value, onChange }: Omit<FieldProps<SurfaceRect[]>, "label">) {
  const counter = useRef(value.length);
  const pending = useRef<string | null>(null);
  const newSurface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (pending.current) {
      newSurface.current?.querySelector<HTMLInputElement>("[data-tape]")?.focus();
      pending.current = null;
    }
  }, [value.length]);
  function add(subtract: boolean) {
    const n = ++counter.current;
    pending.current = "surface-" + n;
    onChange([...value, {
      id: pending.current, label: (subtract ? "Opening " : "Area ") + n,
      widthRaw: "", heightRaw: "", subtract,
    }]);
  }
  return (
    <div className="tc-surfaces">
      {value.map(surface => {
        const patch = (delta: Partial<SurfaceRect>) =>
          onChange(value.map(item => item.id === surface.id ? { ...item, ...delta } : item));
        const removable = surface.subtract || value.filter(item => !item.subtract).length > 1;
        return (
          <div className="tc-surface" key={surface.id} ref={pending.current === surface.id ? newSurface : null}>
            <div className="tc-row">
              {surface.subtract && <span className="tc-minus" aria-label="Subtract opening"><Minus size={16} /></span>}
              <strong>{surface.label}</strong>
              {removable && (
                <button type="button" aria-label={"Delete " + surface.label}
                  onClick={() => onChange(value.filter(item => item.id !== surface.id))}>
                  <Trash2 size={18} />
                </button>
              )}
            </div>
            <div className="tc-dimensions">
              <TapeField area={surface.label} label="Width" value={surface.widthRaw} onChange={widthRaw => patch({ widthRaw })} />
              <X size={16} aria-label="times" />
              <TapeField area={surface.label} label="Height" value={surface.heightRaw} onChange={heightRaw => patch({ heightRaw })} />
            </div>
          </div>
        );
      })}
      <div className="tc-options">
        <button type="button" onClick={() => add(false)}><Plus size={16} /> Add wall / area</button>
        <button type="button" onClick={() => add(true)}><Minus size={16} /> Subtract opening</button>
      </div>
    </div>
  );
}

const loads: [DumpsterPresetId, string][] = [
  ["garage-1car", "1-Car Garage"], ["garage-2car", "2-Car Garage"],
  ["garage-packed", "Packed Garage"], ["bath-gut", "Bath Gut"],
  ["kitchen-gut", "Kitchen Gut"], ["deck-demo", "Deck Demo"],
  ["roof-tearoff", "Roof Tear-Off"], ["custom", "Custom Pile"],
];

function Answer({ toolId, onAddToJobList, result }: CalculatorProps & { result: CalcResult | null }) {
  const [label, setLabel] = useState("");
  const [savedSummary, setSavedSummary] = useState<string | null>(null);
  const added = savedSummary === result?.orderSummary;
  const name = TOOLS.find(tool => tool.id === toolId)?.name ?? toolId;
  useEffect(() => {
    if (!savedSummary) return;
    const timer = window.setTimeout(() => setSavedSummary(null), 1600);
    return () => window.clearTimeout(timer);
  }, [savedSummary]);
  function save() {
    if (!result) return;
    onAddToJobList({
      toolId, roomLabel: label.trim() || name, headline: result.headline,
      orderSummary: result.orderSummary, // The price subline contains private profit and margin figures.
      detailLine: toolId === "price" ? "" : result.subline,
    });
    setSavedSummary(result.orderSummary);
  }
  return (
    <section className="tc-answer" aria-label="Result">
      <div aria-live="polite" aria-atomic="true">
        <h2 className={result && result.headline.length > 12 ? "tc-long" : ""}>
          {result ? result.headline : "Check inputs"}
        </h2>
        {result && <div className="tc-subline">{result.subline}</div>}
      </div>
      {result && result.mathLines.length === 0 && result.note && <p>{result.note}</p>}
      {result && result.mathLines.length > 0 && (
        <div className="tc-breakdown">
          <div className="tc-metrics">
            {result.metrics.map(metric => (
              <span key={metric.label}>{metric.label} <b>{metric.value}</b></span>
            ))}
          </div>
          {result.note && <p>{result.note}</p>}
          <details>
            <summary>Show math <ChevronDown size={16} /></summary>
            <ol>{result.mathLines.map((line, index) => <li key={index}>{line}</li>)}</ol>
          </details>
          <div className="tc-save">
            <input aria-label="Room or label" placeholder="Room / label" value={label}
              onChange={event => { setLabel(event.target.value); setSavedSummary(null); }} />
            <button type="button" className="t2c-pill-btn t2c-pill-btn-primary" disabled={added}
              onClick={save} aria-live="polite">{added ? "Added ✓" : "+ Add to Job List"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

export function CalculatorView(props: CalculatorProps) {
  return <Calculator key={props.toolId} {...props} />;
}

function Calculator(props: CalculatorProps) {
  const container = useRef<HTMLDivElement>(null);
  const [tile, setTile] = useState<TileInput>(DEFAULT_TILE);
  const [siding, setSiding] = useState<SidingInput>(DEFAULT_SIDING);
  const [deck, setDeck] = useState<DeckingInput>(DEFAULT_DECKING);
  const [mix, setMix] = useState<ConcreteInput>(DEFAULT_CONCRETE);
  const [thickness, setThickness] = useState(String(DEFAULT_CONCRETE.thicknessIn));
  const [diameter, setDiameter] = useState(String(DEFAULT_CONCRETE.holeDiameterIn));
  const [load, setLoad] = useState<DumpsterInput>(DEFAULT_DUMPSTER);
  const [stairs, setStairs] = useState<StairsInput>(DEFAULT_STAIRS);
  const [price, setPrice] = useState<PriceInput>(DEFAULT_PRICE);

  useLayoutEffect(() => {
    const root = container.current;
    window.scrollTo(0, 0);
    const header = root?.closest(".t2c-shell")?.querySelector(".t2c-header");
    if (!root || !header) return;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--header-height", header.getBoundingClientRect().height + "px");
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  let result: CalcResult | null;
  let controls: ReactNode;
  const positive = (value: string) => (parseMeasurement(value) ?? 0) > 0;
  switch (props.toolId) {
    case "tile":
    case "siding": {
      const isTile = props.toolId === "tile";
      const data = isTile ? tile : siding;
      const valid = data.surfaces.every(s => positive(s.widthRaw) && positive(s.heightRaw));
      result = valid ? isTile ? calcTile(tile) : calcSiding(siding) : null;
      controls = (
        <>
          <Surfaces value={data.surfaces} onChange={surfaces =>
            isTile ? setTile({ ...tile, surfaces }) : setSiding({ ...siding, surfaces })} />
          {isTile ? (
            <Choices label="Coverage per box · sq ft" value={tile.boxSqFt}
              options={[[10, "10"], [12, "12"], [15, "15"]]}
              onChange={boxSqFt => setTile({ ...tile, boxSqFt })} />
          ) : (
            <Choices label="Coverage per piece" value={siding.unitCoverageSqFt}
              options={[[32, "4×8 Sheet (32 sf)"], [6.875, "Lap Plank (6.9 sf)"], [100, "Square (100 sf)"]]}
              onChange={unitCoverageSqFt => setSiding({
                ...siding, unitCoverageSqFt,
                unitLabel: unitCoverageSqFt === 32 ? DEFAULT_SIDING.unitLabel : unitCoverageSqFt === 100 ? "squares" : "lap planks",
              })} />
          )}
          <Waste value={data.wastePct} onChange={wastePct =>
            isTile ? setTile({ ...tile, wastePct }) : setSiding({ ...siding, wastePct })} />
        </>
      );
      break;
    }
    case "decking":
      result = positive(deck.lengthRaw) && positive(deck.widthRaw) ? calcDecking(deck) : null;
      controls = (
        <>
          <div className="tc-dimensions">
            <TapeField label="Length" value={deck.lengthRaw} onChange={lengthRaw => setDeck({ ...deck, lengthRaw })} />
            <X size={16} />
            <TapeField label="Width" value={deck.widthRaw} onChange={widthRaw => setDeck({ ...deck, widthRaw })} />
          </div>
          <Choices label="Board width" value={deck.boardWidthIn}
            options={[[5.5, '5.5" (5/4×6)'], [3.5, '3.5" (2×4)']]}
            onChange={boardWidthIn => setDeck({ ...deck, boardWidthIn })} />
          <Choices label="Board gap" value={deck.gapIn} options={[[0.125, '1/8"'], [0.1875, '3/16"']]}
            onChange={gapIn => setDeck({ ...deck, gapIn })} />
          <Choices label="Stock length" value={deck.boardLengthFt} options={[[12, "12'"], [16, "16'"], [20, "20'"]]}
            onChange={boardLengthFt => setDeck({ ...deck, boardLengthFt })} />
          <Waste value={deck.wastePct} onChange={wastePct => setDeck({ ...deck, wastePct })} />
        </>
      );
      break;
    case "concrete": {
      const slab = mix.mode === "slab";
      const thicknessIn = parseMeasurement(thickness, "in") ?? 0;
      const holeDiameterIn = parseMeasurement(diameter, "in") ?? 0;
      const valid = slab
        ? positive(mix.lengthRaw) && positive(mix.widthRaw) && thicknessIn > 0
        : positive(mix.holeDepthRaw) && holeDiameterIn > 0 && mix.holeCount >= 1 && Number.isInteger(mix.holeCount);
      result = valid ? calcConcrete({ ...mix, thicknessIn, holeDiameterIn }) : null;
      controls = (
        <>
          <Choices<ConcreteInput["mode"]> label="Pour" value={mix.mode}
            options={[["slab", "Slab / Pad"], ["holes", "Post Holes / Sonotubes"]]}
            onChange={mode => setMix({ ...mix, mode })} />
          {slab ? (
            <>
              <div className="tc-dimensions">
                <TapeField label="Length" value={mix.lengthRaw} onChange={lengthRaw => setMix({ ...mix, lengthRaw })} />
                <X size={16} />
                <TapeField label="Width" value={mix.widthRaw} onChange={widthRaw => setMix({ ...mix, widthRaw })} />
              </div>
              <TapeField label="Thickness" value={thickness} unit="in" onChange={setThickness} />
            </>
          ) : (
            <>
              <NumberField label="Hole count" count min={1} value={mix.holeCount}
                onChange={holeCount => setMix({ ...mix, holeCount })} />
              <div className="tc-pair">
                <TapeField label="Diameter" value={diameter} unit="in" onChange={setDiameter} />
                <TapeField label="Depth" value={mix.holeDepthRaw} onChange={holeDepthRaw => setMix({ ...mix, holeDepthRaw })} />
              </div>
            </>
          )}
          <Choices<60 | 80> label="Bag size" value={mix.bagWeightLb} options={[[80, "80 lb"], [60, "60 lb"]]}
            onChange={bagWeightLb => setMix({ ...mix, bagWeightLb })} />
          <Waste value={mix.wastePct} onChange={wastePct => setMix({ ...mix, wastePct })} />
        </>
      );
      break;
    }
    case "dumpster": {
      const custom = load.preset === "custom";
      const measured = custom || load.preset === "deck-demo";
      const valid = (!measured || (positive(load.lengthRaw) && positive(load.widthRaw)))
        && (!custom || positive(load.heightRaw));
      result = valid ? calcDumpster(load) : null;
      controls = (
        <>
          <Choices cards label="Debris source" value={load.preset} options={loads}
            onChange={preset => setLoad({ ...load, preset })} />
          {measured && (
            <>
              <div className="tc-dimensions">
                <TapeField label="Length" value={load.lengthRaw} onChange={lengthRaw => setLoad({ ...load, lengthRaw })} />
                <X size={16} />
                <TapeField label="Width" value={load.widthRaw} onChange={widthRaw => setLoad({ ...load, widthRaw })} />
              </div>
              {custom && <TapeField label="Height" value={load.heightRaw} onChange={heightRaw => setLoad({ ...load, heightRaw })} />}
            </>
          )}
          {!custom && <Choices label="Load" value={load.loadFactor} options={[[0.75, "Light"], [1, "Normal"], [1.25, "Heavy"]]}
            onChange={loadFactor => setLoad({ ...load, loadFactor })} />}
        </>
      );
      break;
    }
    case "stairs":
      result = positive(stairs.totalRiseRaw) && positive(stairs.stairWidthRaw) ? calcStairs(stairs) : null;
      controls = (
        <>
          <div className="tc-pair">
            <TapeField label="Total Rise" unit="in" value={stairs.totalRiseRaw} onChange={totalRiseRaw => setStairs({ ...stairs, totalRiseRaw })} />
            <TapeField label="Stair Width" unit="in" value={stairs.stairWidthRaw} onChange={stairWidthRaw => setStairs({ ...stairs, stairWidthRaw })} />
          </div>
          <Choices label="Target riser" value={stairs.targetRiserIn} options={[[7, '7"'], [7.25, '7.25"'], [7.5, '7.5"']]}
            onChange={targetRiserIn => setStairs({ ...stairs, targetRiserIn })} />
          <Choices label="Tread depth" value={stairs.treadDepthIn} options={[[10, '10"'], [10.5, '10.5"'], [11, '11"']]}
            onChange={treadDepthIn => setStairs({ ...stairs, treadDepthIn })} />
        </>
      );
      break;
    case "price": {
      const margin = price.mode === "margin";
      const valid = [price.materialCost, price.laborRate, price.laborHours, price.percent].every(n => n >= 0)
        && price.crewSize >= 1 && Number.isInteger(price.crewSize) && (!margin || price.percent < 99);
      result = valid ? calcPrice(price) : null;
      controls = (
        <>
          <div className="tc-pair">
            <NumberField label="Material cost ($)" value={price.materialCost} onChange={materialCost => setPrice({ ...price, materialCost })} />
            <NumberField label="Labor hours" value={price.laborHours} onChange={laborHours => setPrice({ ...price, laborHours })} />
            <NumberField label="Hourly rate ($)" value={price.laborRate} onChange={laborRate => setPrice({ ...price, laborRate })} />
            <NumberField label="Crew size" count min={1} value={price.crewSize} onChange={crewSize => setPrice({ ...price, crewSize })} />
          </div>
          <Choices<PriceInput["mode"]> label="Pricing method" value={price.mode} options={[["markup", "Markup"], ["margin", "Margin"]]}
            onChange={mode => setPrice({ ...price, mode })} />
          <Choices label={margin ? "Margin" : "Markup"} value={price.percent}
            options={[25, 35, 40, 50, 60].map(n => [n, n + "%"])}
            onChange={percent => setPrice({ ...price, percent })} />
          <NumberField label="Custom percentage (%)" value={price.percent} max={margin ? 98.99 : undefined}
            onChange={percent => setPrice({ ...price, percent })} />
        </>
      );
      break;
    }
    default: {
      const exhaustive: never = props.toolId;
      return exhaustive;
    }
  }

  return (
    <div className="tc-calculator" ref={container}>
      <style>{styles}</style>
      <Answer {...props} result={result} />
      <section className="tc-controls" aria-label="Calculator inputs">{controls}</section>
    </div>
  );
}

const styles = `
.tc-calculator { --header-height: 69px; min-width: 0; }
.tc-answer {
  position: sticky; top: var(--header-height); z-index: 5;
  max-height: calc(68dvh - var(--header-height)); overflow: auto;
  padding: 16px; border-radius: 13px; color: var(--ink-text); background: var(--ink-card);
  overflow-wrap: anywhere; border-top: 4px solid var(--accent);
}
.tc-answer > div:first-child { position: sticky; top: 0; background: var(--ink-card); }
.tc-answer h2 { margin: 0; font: 800 clamp(32px, 9.6vw, 50px)/1.12 var(--font-mono); letter-spacing: -.055em; }
.tc-answer h2.tc-long { font-size: clamp(26px, 7.6vw, 39px); }
.tc-subline { margin-top: 6px; font-size: 15px; line-height: 1.35; }
.tc-metrics { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 12px; }
.tc-metrics span {
  padding: 5px 8px; background: rgb(255 255 255 / .09); border-radius: 7px;
  color: var(--ink-muted); font-size: 13px; line-height: 1.35;
}
.tc-metrics b { font-family: var(--font-mono); color: var(--ink-text); }
.tc-breakdown p { margin: 10px 0 0; padding-left: 9px; border-left: 3px solid var(--accent); font-size: 14px; }
.tc-answer summary {
  display: flex; align-items: center; gap: 6px; min-height: 44px;
  cursor: pointer; font-size: 14px; font-weight: 700; list-style: none;
}
.tc-answer summary::-webkit-details-marker { display: none; }
.tc-answer details[open] svg { transform: rotate(180deg); }
.tc-answer ol { margin: 0 0 16px; padding-left: 22px; font-size: 14px; }
.tc-answer li + li { margin-top: 6px; }
.tc-save { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.tc-save button {
  min-height: 48px; padding: 8px 12px; font-size: 15px; font-weight: 750;
  background: color-mix(in srgb, var(--accent) 55%, var(--accent-dark));
}
.tc-calculator input {
  min-width: 0; width: 100%; min-height: 48px; padding: 9px 10px; border: 1px solid var(--border-strong);
  background: var(--surface); color: var(--text); border-radius: 9px; font: 650 17px var(--font-mono);
}
.tc-save input { font: 500 16px var(--font-sans); }
.tc-calculator input::placeholder { color: var(--muted); opacity: 1; }
.tc-controls {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 16px; margin-top: 12px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 13px;
}
.tc-label { display: block; color: var(--muted); font-size: 14px; line-height: 1.3; font-weight: 650; }
.tc-label small { font: inherit; font-weight: 500; }
.tc-label input, .tc-options, .tc-cards { margin-top: 7px; }
.tc-measure { position: relative; display: block; }
.tc-measure input { padding-right: 32px; }
.tc-measure svg { pointer-events: none; position: absolute; right: 10px; bottom: 15px; color: var(--muted); }
.tc-measure:focus-within svg { color: var(--accent); }
.tc-calculator input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.tc-calculator input[aria-invalid=true] { border-color: var(--danger); }
.tc-error { display: block; color: var(--danger); font: 600 13px/1.35 var(--font-sans); margin-top: 5px; }
.tc-pair, .tc-dimensions, .tc-cards { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
.tc-dimensions { grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); gap: 6px; }
.tc-dimensions > svg { margin-top: 41px; color: var(--muted); }
.tc-options { display: flex; flex-wrap: wrap; gap: 7px; }
.tc-controls button {
  min-height: 46px; min-width: 44px; flex: 1 1 auto; display: inline-flex; justify-content: center;
  align-items: center; gap: 4px; padding: 8px; border: 1px solid var(--border-strong); border-radius: 10px;
  background: var(--surface); font: 650 14px/1.3 var(--font-sans); cursor: pointer; touch-action: manipulation;
}
.tc-options button[aria-pressed] { font-family: var(--font-mono); }
.tc-controls button[aria-pressed=true] {
  border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--accent-soft); color: var(--accent-dark);
}
.tc-controls button:hover { border-color: var(--accent); }
.tc-controls button:active { background: var(--surface-2); }
.tc-cards { gap: 8px; }
.tc-cards button { min-height: 62px; font-size: 15px; }
.tc-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.tc-row button { flex: none; margin-left: auto; background: transparent; color: var(--muted); }
.tc-minus { display: inline-flex; align-items: center; padding: 4px 7px; background: var(--surface-2); font: 650 13px var(--font-sans); border-radius: 6px; }
.tc-surface + .tc-surface { border-top: 1px solid var(--border); padding-top: 10px; }
.tc-surface { margin-bottom: 14px; }
.tc-calculator:has(.tc-pad) { padding-bottom: calc(390px + env(safe-area-inset-bottom)); }
.tc-calculator:has(.tc-pad) .tc-breakdown { display: none; }
.tc-calculator:has(.tc-pad) .tc-answer { padding: 10px 14px; max-height: 20dvh; }
.tc-calculator:has(.tc-pad) h2 { font-size: clamp(23px, 6vw, 34px); }
@media (max-width: 420px) {
  .tc-controls, .tc-answer { padding: 13px; }
  .tc-surfaces button { font-size: 13px; padding-inline: 6px; }
  .tc-options { gap: 6px; }
  .tc-options button[aria-pressed] { padding-inline: 6px; }
}
@media (max-height: 550px) {
  .tc-calculator:has(.tc-pad) .tc-answer { position: static; }
  .tc-calculator:has(.tc-pad) .tc-subline { display: none; }
  .tc-answer { max-height: 45dvh; }
}
`;

import { Delete } from "lucide-react";

interface TapeKeypadProps {
  value: string;
  fieldLabel: string;
  onChange: (next: string) => void;
  onNext?: () => void;
  onClose: () => void;
}

const fractions = ["1/8", "1/4", "3/8", "1/2", "5/8", "3/4", "7/8"];
const keys = ["7", "8", "9", "'", "4", "5", "6", '"', "1", "2", "3", "⌫", "Clear", "0", ".", "Done"];

function appendKey(value: string, key: string) {
  const raw = value.trimEnd();
  if (key === "Clear") return "";
  if (key === "⌫") return raw.slice(0, -1).trimEnd();
  if (key.includes("/")) {
    // Fractions are inches, including when no feet or whole inches were entered.
    const whole = raw.replace(/["″]$/, "").replace(/(?:^|\s)\d+\/\d+$/, "").trimEnd();
    return [whole, key].filter(Boolean).join(" ") + '"';
  }
  if (key === '"') return raw && !/['′"″]$/.test(raw) ? raw + '"' : raw;
  if (key === "'") return /^\d+(?:\.\d+)?$/.test(raw) ? raw + "'" : raw;
  if (/["″]$/.test(raw)) return raw;
  if (key === "." && raw.split(/['′]/).pop()?.includes(".")) return raw;
  return raw + (/['′]$/.test(raw) ? " " : "") + key;
}

export function TapeKeypad({ value, fieldLabel, onChange, onNext, onClose }: TapeKeypadProps) {
  function press(key: string) {
    if (key === "Done") return onClose();
    // Match physical typing when the field's example is selected on focus.
    const field = document.activeElement;
    const selected = field instanceof HTMLInputElement && field.hasAttribute("data-tape")
      && field.selectionStart === 0 && field.selectionEnd === value.length;
    onChange(appendKey(selected && /^[0-9.]$/.test(key) ? "" : value, key));
  }

  return (
    <section
      className="tc-pad"
      aria-label="Tape keypad"
      onPointerDown={event => event.preventDefault()}
    >
      <style>{styles}</style>
      <div className="tc-pad-bar">
        <div>
          <span>{fieldLabel}</span>
          <strong dir="ltr">{value || "—"}</strong>
        </div>
        {onNext && <button type="button" onClick={onNext}>Next</button>}
        <button type="button" onClick={onClose}>Done</button>
      </div>
      <div className="tc-fractions">
        {fractions.map(fraction => (
          <button key={fraction} type="button" onClick={() => onChange(appendKey(value, fraction))}>
            {fraction}
          </button>
        ))}
      </div>
      <div className="tc-keys">
        {keys.map(key => (
          <button
            key={key}
            type="button"
            aria-label={key === "⌫" ? "Backspace" : undefined}
            onClick={() => press(key)}
          >
            {key === "⌫" ? <Delete size={23} /> : key}
            {key === "'" && <small>ft</small>}
            {key === '"' && <small>in</small>}
          </button>
        ))}
      </div>
    </section>
  );
}

const styles = `
.tc-pad {
  position: fixed; z-index: 40; bottom: 0; inset-inline: 0; margin: auto;
  width: min(100%, 560px); background: var(--surface-2); color: var(--text);
  border: 1px solid var(--border-strong); border-bottom: 0; border-radius: 16px 16px 0 0;
  padding: 8px max(8px, env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
  max-height: 88dvh; overflow: auto; overscroll-behavior: contain;
  font: 700 20px/1.2 var(--font-mono);
}
.tc-pad-bar, .tc-keys, .tc-fractions { display: grid; gap: 6px; }
.tc-pad-bar { grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; padding-left: 4px; }
.tc-pad-bar span, .tc-pad-bar strong { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tc-pad-bar span { color: var(--muted); font: 600 13px/1.4 var(--font-sans); }
.tc-pad-bar strong { overflow-x: auto; text-overflow: clip; }
.tc-pad button {
  min-height: 44px; min-width: 0; cursor: pointer; touch-action: manipulation;
  border: 1px solid var(--border-strong); border-radius: 9px; background: var(--surface);
  display: flex; align-items: center; justify-content: center; padding: 0; font: inherit;
}
.tc-pad-bar button, .tc-keys button:nth-last-child(4), .tc-keys button:last-child {
  font: 700 16px var(--font-sans);
}
.tc-pad-bar button { padding: 0 12px; color: var(--accent-dark); }
.tc-fractions { grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin: 8px 0; font-size: 15px; }
.tc-keys { grid-template-columns: repeat(4, minmax(0, 1fr)); font-size: 23px; }
.tc-keys button { min-height: clamp(44px, 6.3dvh, 60px); }
.tc-keys button:nth-child(4n) { color: var(--accent-dark); }
.tc-keys small { margin-left: 4px; font: 700 14px var(--font-sans); }
.tc-keys button:last-child { background: var(--accent); color: white; font-size: 19px; border-color: var(--accent-dark); }
.tc-pad button:active { background: var(--ink-card); color: var(--ink-text); }
@media (max-width: 349px) { .tc-fractions { gap: 2px; font-size: 13px; } }
@media (min-width: 570px) and (max-height: 550px) {
  .tc-pad {
    display: grid; width: min(100%, 880px); grid-template-columns: 2fr 3fr;
    gap: 6px 12px; max-height: 100dvh;
  }
  .tc-pad-bar { padding: 0; grid-template-columns: 1fr 1fr; }
  .tc-pad-bar > div { grid-column: 1 / -1; min-width: 0; }
  .tc-pad-bar button { padding-inline: 4px; }
  .tc-fractions { grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0; }
  .tc-keys { grid-column: 2; grid-row: 1 / 3; }
}
@media (prefers-reduced-motion: no-preference) {
  .tc-pad { animation: tc-rise 140ms ease-out; }
  @keyframes tc-rise { from { transform: translateY(100%); } }
}
`;

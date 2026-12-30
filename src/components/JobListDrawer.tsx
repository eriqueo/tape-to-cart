import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ClipboardList, Copy, Download, Link2, Trash2, X } from "lucide-react";
import { encodeJobShare, formatJobListText, type JobListItem } from "../core";

interface JobListProps {
  open: boolean;
  jobName: string;
  items: JobListItem[];
  onChangeJobName: (name: string) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

type Feedback =
  | { kind: "copied"; action: "text" | "link" }
  | { kind: "manual"; value: string };

function download(jobName: string, items: JobListItem[]) {
  const body = JSON.stringify({ jobName, items }, null, 2);
  const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = (jobName.trim().replace(/[^\p{L}\p{N}._-]+/gu, "-") || "takeoff") + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function JobListDrawer(props: JobListProps) {
  const { items, jobName } = props;

  // The shell opens URL snapshots before local storage. Retire a snapshot on the
  // first edit, including additions made while the drawer is closed.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.hash.startsWith("#tc1-") && url.hash !== encodeJobShare(jobName, items)) {
      url.hash = "";
      window.history.replaceState(window.history.state, "", url);
    }
  }, [jobName, items]);

  return props.open ? <JobList {...props} /> : null;
}

function JobList({ jobName, items, onChangeJobName, onRemoveItem, onClearAll, onClose }: JobListProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const copySequence = useRef(0);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    setConfirmClear(false);
    setRemoveId(null);
    setFeedback(null);
    copySequence.current++;
  }, [items, jobName]);

  useEffect(() => {
    if (feedback?.kind !== "copied") return;
    const timer = window.setTimeout(() => setFeedback(null), 1800);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy(action: "text" | "link") {
    const sequence = ++copySequence.current;
    const url = new URL(window.location.href);
    if (action === "link") {
      url.hash = encodeJobShare(jobName, items);
      window.history.replaceState(window.history.state, "", url);
    }
    const value = action === "link" ? url.href : formatJobListText(jobName, items);
    try {
      await navigator.clipboard.writeText(value);
      if (sequence === copySequence.current) setFeedback({ kind: "copied", action });
    } catch {
      if (sequence === copySequence.current) setFeedback({ kind: "manual", value });
    }
  }

  const copied = feedback?.kind === "copied" ? feedback.action : null;
  return (
    <dialog
      className="tc-job" ref={dialog} aria-labelledby="tc-job-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <style>{styles}</style>
      <div className="tc-job-body">
        <header>
          <h2 id="tc-job-title">Job List <span>{items.length}</span></h2>
          <button type="button" aria-label="Close Job List" onClick={onClose}><X size={21} /></button>
        </header>
        <div className="tc-job-scroll">
          <label>Job name
            <input value={jobName} placeholder="Smith Master Bath" onChange={event => onChangeJobName(event.target.value)} />
          </label>
          {items.length === 0 ? (
            <div className="tc-empty">
              <ClipboardList size={36} />
              <h3>Start your takeoff</h3>
              Calculate any material, then tap <strong>+ Add to Job List</strong> to save the quantity here.
            </div>
          ) : (
            <>
              <ul>
                {items.map(item => (
                  <li key={item.id}>
                    <div className="tc-item-line">
                      <strong>{item.roomLabel}</strong>
                      {removeId !== item.id && (
                        <button type="button" aria-label={"Remove " + item.roomLabel}
                          onClick={() => { setConfirmClear(false); setRemoveId(item.id); }}>
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                    <h3>{item.headline}</h3>
                    <div>{item.orderSummary}</div>
                    {item.detailLine && <p>{item.detailLine}</p>}
                    {removeId === item.id && (
                      <div className="tc-confirm">
                        <button type="button" onClick={() => setRemoveId(null)}>Cancel</button>
                        <button type="button" className="tc-danger" onClick={() => onRemoveItem(item.id)}>Remove item</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {confirmClear ? (
                <div className="tc-confirm">
                  <button type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
                  <button type="button" className="tc-danger" onClick={onClearAll}>Clear all {items.length}?</button>
                </div>
              ) : (
                <button type="button" className="tc-clear" onClick={() => { setRemoveId(null); setConfirmClear(true); }}>
                  <Trash2 size={16} /> Clear all
                </button>
              )}
            </>
          )}
        </div>
        {items.length > 0 && (
          <footer aria-live="polite">
            {feedback?.kind === "manual" && (
              <label>Clipboard unavailable. Select and copy below.
                <textarea readOnly value={feedback.value} onFocus={event => event.target.select()} />
              </label>
            )}
            <button type="button" className="tc-copy" onClick={() => copy("text")}>
              <Copy size={18} /> {copied === "text" ? "Copied ✓" : "Copy for JobTread / Text"}
            </button>
            <button type="button" onClick={() => copy("link")}>
              <Link2 size={17} /> {copied === "link" ? "Copied ✓" : "Copy Share Link"}
            </button>
            <button type="button" onClick={() => download(jobName, items)}>
              <Download size={17} /> Download JSON
            </button>
          </footer>
        )}
      </div>
    </dialog>
  );
}

const styles = `
html:has(.tc-job[open]) { overflow: hidden; }
.tc-job {
  color: var(--text); background: var(--bg); border: none; padding: 0; margin: auto 0 auto auto;
  width: min(100%, 480px); max-width: 100%; max-height: 100dvh; height: 100dvh; overflow: hidden;
}
.tc-job::backdrop { background: rgb(24 22 20 / .52); }
.tc-job-body { display: grid; height: 100%; grid-template-rows: auto minmax(0, 1fr) auto; overflow-wrap: anywhere; }
.tc-job header, .tc-item-line, .tc-confirm { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.tc-job header, .tc-job footer { background: var(--surface); padding: 12px 16px; }
.tc-job header { padding-top: max(12px, env(safe-area-inset-top)); border-bottom: 1px solid var(--border); }
.tc-job h2, .tc-job h3 { margin: 0; line-height: 1.2; }
.tc-job h2 span { font: 600 17px var(--font-mono); color: var(--muted); }
.tc-job button {
  min-height: 46px; min-width: 44px; padding: 8px; border: 1px solid var(--border-strong);
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  background: var(--surface); color: var(--text); font: 650 14px/1.3 var(--font-sans);
  border-radius: 9px; cursor: pointer; touch-action: manipulation;
}
.tc-job button:hover { border-color: var(--accent); }
.tc-job button:active { background: var(--surface-2); }
.tc-job-scroll { overflow: auto; overscroll-behavior: contain; padding: 16px; }
.tc-job label { display: block; font-size: 14px; font-weight: 650; color: var(--muted); }
.tc-job input, .tc-job textarea {
  display: block; width: 100%; min-height: 48px; padding: 10px 12px; margin-top: 6px;
  color: var(--text); background: var(--surface); border: 1px solid var(--border-strong);
  border-radius: 9px; font: 600 16px var(--font-sans);
}
.tc-job ul { list-style: none; margin: 16px 0 10px; padding: 0; }
.tc-job li {
  padding: 10px 14px 15px; margin-bottom: 10px; border: 1px solid var(--border);
  background: var(--surface); border-radius: 12px; font-size: 15px;
}
.tc-job li h3 { font: 750 23px/1.2 var(--font-mono); letter-spacing: -.04em; margin: 6px 0 8px; }
.tc-job li p { margin: 6px 0 0; color: var(--muted); font-size: 14px; }
.tc-job .tc-item-line button, .tc-job .tc-clear { color: var(--muted); background: transparent; border-color: transparent; }
.tc-job .tc-danger { color: var(--danger); border-color: currentColor; }
.tc-job .tc-confirm { justify-content: end; margin-top: 10px; }
.tc-job footer {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; border-top: 1px solid var(--border);
  padding-bottom: calc(12px + env(safe-area-inset-bottom)); max-height: 46dvh; overflow: auto;
}
.tc-job footer label, .tc-job .tc-copy { grid-column: 1 / -1; }
.tc-job .tc-copy { background: var(--accent); border-color: var(--accent); color: white; min-height: 50px; font-size: 19px; font-weight: 700; }
.tc-job .tc-copy:active { background: var(--accent-dark); }
.tc-empty { text-align: center; margin: 12dvh auto 0; max-width: 290px; color: var(--muted); }
.tc-empty h3 { color: var(--text); margin: 12px 0 8px; }
@media (max-width: 540px) {
  .tc-job { margin: auto 0 0; height: 92dvh; width: 100%; border-radius: 18px 18px 0 0; }
  .tc-job header { padding-top: 12px; }
  .tc-job footer button:not(.tc-copy) { font-size: 13px; padding-inline: 5px; }
}
`;

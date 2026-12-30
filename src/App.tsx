import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Calculator,
  ClipboardList,
  Grid2x2,
  Hammer,
  Layers,
  Package,
  Ruler,
  Trash2,
} from "lucide-react";
import { decodeJobShare, TOOLS } from "./core";
import type { JobListItem, ToolId } from "./core/types";
import { CalculatorView, JobListDrawer } from "./components";

const STORAGE_KEY = "tapeToCart.jobList.v1";

interface StoredJob {
  jobName: string;
  items: JobListItem[];
}

function loadInitialJob(): StoredJob {
  // Check URL hash first for shared job takeoff
  try {
    const hash = window.location.hash;
    if (hash && hash.includes("tc1-")) {
      const decoded = decodeJobShare(hash);
      if (decoded) return decoded;
    }
  } catch {
    // fall back to localStorage
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredJob>;
      if (Array.isArray(parsed.items)) {
        return {
          jobName: typeof parsed.jobName === "string" && parsed.jobName ? parsed.jobName : "Current Walkthrough",
          items: parsed.items,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return { jobName: "Current Walkthrough", items: [] };
}

function toolIcon(id: ToolId) {
  const props = { size: 22, strokeWidth: 2 };
  switch (id) {
    case "tile":
      return <Grid2x2 {...props} />;
    case "decking":
      return <Ruler {...props} />;
    case "siding":
      return <Layers {...props} />;
    case "concrete":
      return <Package {...props} />;
    case "dumpster":
      return <Trash2 {...props} />;
    case "stairs":
      return <Hammer {...props} />;
    case "price":
      return <Calculator {...props} />;
  }
}

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [job, setJob] = useState<StoredJob>(() => loadInitialJob());
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  // Persist job list locally for offline job-site reliability
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(job));
    } catch {
      // ignore storage quota
    }
  }, [job]);

  // Open Job List automatically if loaded from a shared #tc1- link
  useEffect(() => {
    if (window.location.hash.includes("tc1-") && job.items.length > 0) {
      setDrawerOpen(true);
    }
  }, []);

  const handleAddToJobList = useCallback(
    (entry: Omit<JobListItem, "id" | "createdAt">) => {
      const item: JobListItem = {
        ...entry,
        id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setJob((prev) => ({
        ...prev,
        items: [item, ...prev.items],
      }));
    },
    []
  );

  const handleRemoveItem = useCallback((id: string) => {
    setJob((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== id),
    }));
  }, []);

  const handleClearAll = useCallback(() => {
    setJob((prev) => ({ ...prev, items: [] }));
  }, []);

  const activeMeta = activeTool ? TOOLS.find((t) => t.id === activeTool) : null;

  return (
    <div className="t2c-shell">
      <header className="t2c-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {activeTool ? (
            <button
              type="button"
              className="t2c-pill-btn"
              onClick={() => setActiveTool(null)}
              aria-label="Back to all calculators"
              style={{ padding: "8px 12px" }}
            >
              <ArrowLeft size={18} />
              <span>All</span>
            </button>
          ) : null}
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 800,
                fontSize: activeTool ? 18 : 20,
                letterSpacing: "-0.02em",
                lineHeight: 1.15,
              }}
            >
              {activeMeta ? activeMeta.name : "Tape to Cart"}
            </div>
            {!activeTool && (
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                Measure a space. Know what to buy.
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          className={job.items.length > 0 ? "t2c-pill-btn t2c-pill-btn-primary" : "t2c-pill-btn"}
          onClick={() => setDrawerOpen(true)}
          aria-label={`Open Job List (${job.items.length} items)`}
        >
          <ClipboardList size={18} />
          <span>Job List</span>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 13,
              padding: "1px 6px",
              borderRadius: 999,
              background: job.items.length > 0 ? "rgba(255,255,255,0.22)" : "var(--surface-2)",
            }}
          >
            {job.items.length}
          </span>
        </button>
      </header>

      <main className="t2c-main">
        {!activeTool ? (
          <div>
            <div className="t2c-home-grid" role="list" aria-label="Job-site calculators">
              {TOOLS.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  role="listitem"
                  className="t2c-tool-card"
                  onClick={() => setActiveTool(tool.id)}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {toolIcon(tool.id)}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 2 }}>
                      {tool.name}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--accent)",
                        marginBottom: 4,
                      }}
                    >
                      → {tool.shortOutput}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.35 }}>
                      {tool.description}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div
              style={{
                marginTop: 20,
                padding: "14px 16px",
                borderRadius: 12,
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                fontSize: 13,
                color: "var(--muted)",
                lineHeight: 1.5,
              }}
            >
              <strong style={{ color: "var(--text)" }}>Built for the job site:</strong> Tap any
              dimension to use the feet-inches-fractions keypad (no decimal math). Works offline
              from your iPhone Home Screen, and copies straight into JobTread or a text to your
              supplier.
            </div>
          </div>
        ) : (
          <CalculatorView
            toolId={activeTool}
            onAddToJobList={handleAddToJobList}
          />
        )}
      </main>

      <JobListDrawer
        open={drawerOpen}
        jobName={job.jobName}
        items={job.items}
        onChangeJobName={(name) => setJob((prev) => ({ ...prev, jobName: name }))}
        onRemoveItem={handleRemoveItem}
        onClearAll={handleClearAll}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}

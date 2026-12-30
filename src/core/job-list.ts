import { TOOLS } from "./calculators";
import type { JobListItem, ToolId } from "./types";

const SHARE_PREFIX = "tc1-";

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Plain text for a JobTread note or a text to the lumberyard. */
export function formatJobListText(jobName: string, items: JobListItem[]): string {
  const title = oneLine(jobName) || "Job list";
  if (items.length === 0) return `${title}\n\nNothing on the list yet.`;

  const blocks = items.map((item) => {
    const room = oneLine(item.roomLabel);
    const order = oneLine(item.orderSummary) || oneLine(item.headline);
    const detail = oneLine(item.detailLine);
    const line = `- ${room ? `${room}: ` : ""}${order}`;
    return detail && detail !== order ? `${line}\n  ${detail}` : line;
  });
  return `${title}\n\n${blocks.join("\n")}`;
}

type SharedItem = [
  id: string,
  toolId: ToolId,
  roomLabel: string,
  headline: string,
  orderSummary: string,
  detailLine: string,
  createdAt: number,
];

/** Pack a job into a link hash. Items are arrays, not objects, to keep texted links short. */
export function encodeJobShare(jobName: string, items: JobListItem[]): string {
  const packed = items.map(
    (i): SharedItem => [i.id, i.toolId, i.roomLabel, i.headline, i.orderSummary, i.detailLine, i.createdAt],
  );
  const bytes = new TextEncoder().encode(JSON.stringify([jobName, packed]));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const base64url = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `#${SHARE_PREFIX}${base64url}`;
}

function parseToolId(value: unknown): ToolId | null {
  return TOOLS.find((tool) => tool.id === value)?.id ?? null;
}

function parseSharedItem(value: unknown): JobListItem | null {
  if (!Array.isArray(value) || value.length !== 7) return null;
  const fields: unknown[] = value;
  const [id, rawToolId, roomLabel, headline, orderSummary, detailLine, createdAt] = fields;
  const toolId = parseToolId(rawToolId);
  if (
    toolId === null ||
    typeof id !== "string" ||
    typeof roomLabel !== "string" ||
    typeof headline !== "string" ||
    typeof orderSummary !== "string" ||
    typeof detailLine !== "string" ||
    typeof createdAt !== "number"
  ) {
    return null;
  }
  return { id, toolId, roomLabel, headline, orderSummary, detailLine, createdAt };
}

/** Read a shared link hash. Returns null for anything damaged, so a cut-off link never loads half a job. */
export function decodeJobShare(hash: string): { jobName: string; items: JobListItem[] } | null {
  const match = /^#?tc1-([A-Za-z0-9_-]+)$/.exec(hash.trim());
  if (!match?.[1]) return null;

  let payload: unknown;
  try {
    const binary = atob(match[1].replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }

  if (!Array.isArray(payload) || payload.length !== 2) return null;
  const parts: unknown[] = payload;
  const [jobName, rawItems] = parts;
  if (typeof jobName !== "string" || !Array.isArray(rawItems)) return null;

  const items: JobListItem[] = [];
  for (const raw of rawItems) {
    const item = parseSharedItem(raw);
    if (item === null) return null;
    items.push(item);
  }
  return { jobName, items };
}

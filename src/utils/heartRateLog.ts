import { ContractionMark, Phase } from '../types/index';

/** One heart-rate reading during a session. */
export interface HrSample {
  /** Seconds since the session started. */
  t: number;
  bpm: number;
  /** Index of the session phase the reading fell in. */
  phase: number;
  /** Beat-to-beat intervals in ms, when the strap sends them. */
  rr?: number[];
}

/** Heart rate through one hold. */
export interface HoldHeartRate {
  phase: number;
  description: string;
  /** Planned length of the hold, in seconds. */
  planned: number;
  /** Seconds the hold actually lasted (first to last reading in it). */
  actual: number;
  startBpm: number;
  minBpm: number;
  endBpm: number;
  /** Seconds into the hold at which the lowest reading came. */
  minAt: number;
  /** Seconds into the hold when the first contraction was logged. */
  contractionAt?: number;
}

/** A connection event during the session (drop, stall, reconnect, page hidden...). */
export interface HrEvent {
  /** Seconds since the session started. */
  t: number;
  kind: string;
  detail?: string;
  phase: number;
}

export interface HrSessionRecord {
  id: string;
  /** ISO time the session started. */
  startedAt: string;
  focus: string;
  device: string | null;
  phases: { type: string; description: string; duration: number }[];
  samples: HrSample[];
  /** Connection events, for working out why the strap dropped. */
  events?: HrEvent[];
  holds: HoldHeartRate[];
  /** First contractions logged with the button. */
  contractions?: ContractionMark[];
  /** Lowest and highest reading in the whole session. */
  minBpm: number | null;
  maxBpm: number | null;
}

const STORAGE_KEY = 'apnea-hr-log';
/** Sessions kept in the browser (about 40 KB each). */
const MAX_SESSIONS = 60;

const isHoldPhase = (p: Phase | { type: string }): boolean =>
  p.type === 'hold' || p.type === 'max' || p.type === 'max_hold';

/** Per-hold heart rate from a session's readings. */
export function summariseHolds(samples: HrSample[], phases: Phase[], contractions: ContractionMark[] = []): HoldHeartRate[] {
  const holds: HoldHeartRate[] = [];
  phases.forEach((phase, index) => {
    if (!isHoldPhase(phase)) return;
    const inHold = samples.filter((s) => s.phase === index);
    if (inHold.length === 0) return;
    const t0 = inHold[0].t;
    const mark = contractions.find((c) => c.phase === index);
    let min = inHold[0];
    for (const s of inHold) if (s.bpm < min.bpm) min = s;
    holds.push({
      phase: index,
      description: phase.description,
      planned: phase.duration,
      actual: Math.round(inHold[inHold.length - 1].t - t0),
      startBpm: inHold[0].bpm,
      minBpm: min.bpm,
      endBpm: inHold[inHold.length - 1].bpm,
      minAt: Math.round(min.t - t0),
      ...(mark ? { contractionAt: mark.at } : {})
    });
  });
  return holds;
}

export function buildRecord(
  startedAt: Date,
  focus: string,
  device: string | null,
  phases: Phase[],
  samples: HrSample[],
  events: HrEvent[] = [],
  contractions: ContractionMark[] = []
): HrSessionRecord {
  const bpms = samples.map((s) => s.bpm);
  return {
    id: startedAt.toISOString(),
    startedAt: startedAt.toISOString(),
    focus,
    device,
    phases: phases.map((p) => ({ type: String(p.type), description: p.description, duration: p.duration })),
    samples,
    events,
    holds: summariseHolds(samples, phases, contractions),
    contractions,
    minBpm: bpms.length ? Math.min(...bpms) : null,
    maxBpm: bpms.length ? Math.max(...bpms) : null
  };
}

export function loadHrLog(): HrSessionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Add a session to the stored log, dropping the oldest beyond the limit. */
export function saveHrRecord(record: HrSessionRecord): HrSessionRecord[] {
  let log = [...loadHrLog().filter((r) => r.id !== record.id), record];
  log.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  log = log.slice(-MAX_SESSIONS);
  // If the browser's storage is full, drop the oldest sessions until it fits.
  while (log.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(log));
      break;
    } catch {
      log = log.slice(1);
    }
  }
  return log;
}

/** One row per reading, with the phase it fell in. */
export function recordToCsv(record: HrSessionRecord): string {
  const lines = ['seconds,bpm,phase_index,phase_type,phase,rr_ms'];
  for (const s of record.samples) {
    const p = record.phases[s.phase];
    const desc = p ? `"${p.description.replace(/"/g, '""')}"` : '';
    lines.push([s.t.toFixed(1), s.bpm, s.phase, p ? p.type : '', desc, (s.rr || []).join(' ')].join(','));
  }
  return lines.join('\n') + '\n';
}

export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

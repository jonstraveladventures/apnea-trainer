import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Bluetooth, Download } from 'lucide-react';
import useHeartRate, { HeartRateEvent, HeartRateReading } from '../hooks/useHeartRate';
import { ContractionMark, Phase } from '../types';
import { formatTime } from '../utils/trainingLogic';
import {
  HrEvent,
  HrSample,
  HrSessionRecord,
  buildRecord,
  downloadText,
  loadHrLog,
  recordToCsv,
  saveHrRecord
} from '../utils/heartRateLog';

interface HeartRatePanelProps {
  isSessionActive: boolean;
  currentPhase: number;
  sessionPhases: Phase[];
  contractions?: ContractionMark[];
  focus: string;
}

const isHold = (type: string): boolean => type === 'hold' || type === 'max' || type === 'max_hold';

/** Heart rate over the session, with the holds shaded. */
const HeartRateTrace: React.FC<{ samples: HrSample[]; phases: { type: string }[] }> = ({ samples, phases }) => {
  if (samples.length < 2) return null;
  const W = 320;
  const H = 110;
  const PAD_L = 26;
  const PAD_B = 16;
  const tMax = Math.max(samples[samples.length - 1].t, 60);
  const bpms = samples.map((s) => s.bpm);
  const lo = Math.floor((Math.min(...bpms) - 5) / 10) * 10;
  const hi = Math.ceil((Math.max(...bpms) + 5) / 10) * 10;
  const x = (t: number) => PAD_L + (t / tMax) * (W - PAD_L - 4);
  const y = (b: number) => 4 + (1 - (b - lo) / (hi - lo)) * (H - PAD_B - 8);

  // Hold spans, from the first to the last reading in each hold phase.
  const spans: { a: number; b: number }[] = [];
  phases.forEach((p, i) => {
    if (!isHold(p.type)) return;
    const inPhase = samples.filter((s) => s.phase === i);
    if (inPhase.length) spans.push({ a: inPhase[0].t, b: inPhase[inPhase.length - 1].t });
  });

  // Break the line where the strap dropped out, rather than bridging the gap.
  const path = samples.map((s, i) => `${i && s.t - samples[i - 1].t < 5 ? 'L' : 'M'}${x(s.t).toFixed(1)},${y(s.bpm).toFixed(1)}`).join(' ');
  const ticks = [lo, Math.round((lo + hi) / 2), hi];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Heart rate during the session; shaded bands are holds">
      {spans.map((s, i) => (
        <rect key={i} x={x(s.a)} y={4} width={Math.max(x(s.b) - x(s.a), 1)} height={H - PAD_B - 8}
          className="fill-ocean-500/15" />
      ))}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD_L} x2={W - 4} y1={y(t)} y2={y(t)} className="stroke-gray-300 dark:stroke-deep-700" strokeWidth={1} />
          <text x={PAD_L - 4} y={y(t) + 3} textAnchor="end" className="fill-gray-500 dark:fill-deep-400" fontSize={10}>{t}</text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-red-500" strokeWidth={2} strokeLinejoin="round" />
      <text x={PAD_L} y={H - 2} className="fill-gray-500 dark:fill-deep-400" fontSize={10}>0:00</text>
      <text x={W - 4} y={H - 2} textAnchor="end" className="fill-gray-500 dark:fill-deep-400" fontSize={10}>{formatTime(Math.round(tMax))}</text>
    </svg>
  );
};

const HeartRatePanel: React.FC<HeartRatePanelProps> = ({ isSessionActive, currentPhase, sessionPhases, contractions = [], focus }) => {
  const recordingRef = useRef<{ startedAt: Date; startMs: number; samples: HrSample[]; events: HrEvent[] } | null>(null);
  const phaseRef = useRef<number>(currentPhase);
  phaseRef.current = currentPhase;
  const [liveSamples, setLiveSamples] = useState<HrSample[]>([]);
  const [lastRecord, setLastRecord] = useState<HrSessionRecord | null>(() => {
    const log = loadHrLog();
    return log.length ? log[log.length - 1] : null;
  });

  const onReading = useCallback((r: HeartRateReading) => {
    const rec = recordingRef.current;
    if (!rec) return;
    const sample: HrSample = { t: (r.at - rec.startMs) / 1000, bpm: r.bpm, phase: phaseRef.current };
    if (r.rr.length) sample.rr = r.rr;
    rec.samples.push(sample);
    setLiveSamples([...rec.samples]);
  }, []);

  // Connection events are kept for the session, and also shown live.
  const [liveEvents, setLiveEvents] = useState<HrEvent[]>([]);
  const onEvent = useCallback((e: HeartRateEvent) => {
    const rec = recordingRef.current;
    const base = rec ? rec.startMs : sessionlessStartRef.current;
    const ev: HrEvent = { t: (e.at - base) / 1000, kind: e.kind, detail: e.detail, phase: rec ? phaseRef.current : -1 };
    if (rec) rec.events.push(ev);
    setLiveEvents((prev) => [...prev.slice(-19), ev]);
  }, []);
  const sessionlessStartRef = useRef<number>(Date.now());

  const hr = useHeartRate(onReading, onEvent);

  // Start a recording when a session starts; save it when the session ends.
  const phasesRef = useRef<Phase[]>(sessionPhases);
  phasesRef.current = sessionPhases;
  const contractionsRef = useRef<ContractionMark[]>(contractions);
  contractionsRef.current = contractions;
  const focusRef = useRef<string>(focus);
  focusRef.current = focus;
  const deviceRef = useRef<string | null>(hr.deviceName);
  deviceRef.current = hr.deviceName;

  useEffect(() => {
    if (isSessionActive) {
      const now = new Date();
      recordingRef.current = { startedAt: now, startMs: now.getTime(), samples: [], events: [] };
      setLiveSamples([]);
      setLiveEvents([]);
      return;
    }
    const rec = recordingRef.current;
    recordingRef.current = null;
    if (rec && (rec.samples.length > 0 || rec.events.length > 0)) {
      const record = buildRecord(rec.startedAt, focusRef.current, deviceRef.current, phasesRef.current, rec.samples, rec.events, contractionsRef.current);
      saveHrRecord(record);
      setLastRecord(record);
    }
  }, [isSessionActive]);

  const statusText: Record<string, string> = {
    idle: 'Not connected',
    connecting: 'Connecting…',
    connected: hr.deviceName || 'Connected',
    reconnecting: 'Reconnecting…',
    error: hr.error || 'Connection failed'
  };

  const showRecord = !isSessionActive && lastRecord;
  const traceSamples = isSessionActive ? liveSamples : lastRecord?.samples || [];
  const tracePhases = isSessionActive
    ? sessionPhases.map((p) => ({ type: String(p.type) }))
    : lastRecord?.phases || [];

  const downloadLast = () => {
    if (!lastRecord) return;
    const stamp = lastRecord.startedAt.slice(0, 16).replace(/[:T]/g, '-');
    downloadText(`apnea-hr-${stamp}.csv`, recordToCsv(lastRecord), 'text/csv');
  };
  const downloadAll = () => {
    downloadText('apnea-hr-log.json', JSON.stringify(loadHrLog(), null, 1), 'application/json');
  };

  return (
    <div className="mb-6 p-4 bg-white dark:bg-deep-800 rounded-lg border border-gray-200 dark:border-deep-700 text-left">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Heart className={`w-6 h-6 ${hr.status === 'connected' ? 'text-red-500 animate-pulse' : 'text-gray-400 dark:text-deep-500'}`} />
          <div>
            <div className="text-3xl font-bold text-gray-900 dark:text-white tabular-nums" aria-live="off">
              {hr.bpm ?? '--'} <span className="text-sm font-normal text-gray-500 dark:text-deep-300">bpm</span>
            </div>
            <div className={`text-xs ${hr.status === 'error' ? 'text-red-500' : 'text-gray-500 dark:text-deep-400'}`}>
              {statusText[hr.status]}
            </div>
          </div>
        </div>
        {hr.status === 'connected' || hr.status === 'reconnecting' ? (
          <button onClick={hr.disconnect} className="btn-secondary text-xs">Disconnect</button>
        ) : (
          <button onClick={hr.connect} disabled={hr.status === 'connecting'} className="btn-primary text-sm flex items-center gap-1">
            <Bluetooth className="w-4 h-4" /> Connect heart rate strap
          </button>
        )}
      </div>

      {!hr.supported && (
        <p className="mt-2 text-xs text-gray-500 dark:text-deep-400">
          Bluetooth isn't available in this browser. Chrome or Edge on a computer or Android phone can connect to the strap.
        </p>
      )}

      {traceSamples.length > 1 && (
        <div className="mt-3">
          <HeartRateTrace samples={traceSamples} phases={tracePhases} />
        </div>
      )}

      {(() => {
        const events = isSessionActive ? liveEvents : (lastRecord?.events || liveEvents);
        const shown = events.filter((e) => e.kind !== 'connected');
        if (!shown.length) return null;
        const label: Record<string, string> = {
          dropped: 'Dropped', stalled: 'Stalled', attempt_failed: 'Retry failed', reconnected: 'Reconnected',
          page_hidden: 'Page hidden', page_visible: 'Page visible', bluetooth_off: 'Bluetooth off', bluetooth_on: 'Bluetooth on'
        };
        return (
          <div className="mt-3">
            <div className="text-sm font-semibold text-gray-900 dark:text-white mb-1">Connection log</div>
            <ul className="text-xs text-gray-600 dark:text-deep-300 space-y-0.5 tabular-nums">
              {shown.slice(-12).map((e, i) => (
                <li key={i}>
                  <span className="text-gray-400 dark:text-deep-500">{e.t >= 0 ? formatTime(Math.round(e.t)) : ''}</span>{' '}
                  <span className={e.kind === 'dropped' || e.kind === 'stalled' ? 'text-red-500' : ''}>{label[e.kind] || e.kind}</span>
                  {e.detail ? `: ${e.detail}` : ''}
                </li>
              ))}
            </ul>
          </div>
        );
      })()}

      {showRecord && lastRecord && lastRecord.holds.length > 0 && (
        <div className="mt-3">
          <div className="text-sm font-semibold text-gray-900 dark:text-white mb-1">
            Last session: {lastRecord.focus}, {new Date(lastRecord.startedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          </div>
          <table className="w-full text-xs text-gray-600 dark:text-deep-300 tabular-nums">
            <thead>
              <tr className="text-left text-gray-500 dark:text-deep-400">
                <th className="font-normal py-1">Hold</th>
                <th className="font-normal">Length</th>
                <th className="font-normal">Start</th>
                <th className="font-normal">Lowest</th>
                <th className="font-normal">End</th>
                <th className="font-normal">Contraction</th>
              </tr>
            </thead>
            <tbody>
              {lastRecord.holds.map((h, i) => (
                <tr key={h.phase} className="border-t border-gray-100 dark:border-deep-700">
                  <td className="py-1">{i + 1}</td>
                  <td>{formatTime(h.actual)}{h.actual + 2 < h.planned ? ` of ${formatTime(h.planned)}` : ''}</td>
                  <td>{h.startBpm}</td>
                  <td>{h.minBpm} <span className="text-gray-400 dark:text-deep-500">at {formatTime(h.minAt)}</span></td>
                  <td>{h.endBpm}</td>
                  <td>{h.contractionAt !== undefined ? formatTime(h.contractionAt) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex gap-2 mt-2">
            <button onClick={downloadLast} className="btn-secondary text-xs flex items-center gap-1">
              <Download className="w-3 h-3" /> This session (CSV)
            </button>
            <button onClick={downloadAll} className="btn-secondary text-xs flex items-center gap-1">
              <Download className="w-3 h-3" /> All sessions (JSON)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default HeartRatePanel;

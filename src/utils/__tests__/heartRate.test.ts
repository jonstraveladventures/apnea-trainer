import { parseHeartRateMeasurement } from '../../hooks/useHeartRate';
import { summariseHolds, buildRecord, recordToCsv, HrSample } from '../heartRateLog';
import { parseSessionPhases } from '../sessionParsers';
import { SESSION_TEMPLATES } from '../../config/sessionTemplates';
import { Phase } from '../../types';

const view = (bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);

describe('parseHeartRateMeasurement', () => {
  it('reads an 8-bit heart rate with no RR intervals', () => {
    expect(parseHeartRateMeasurement(view([0x00, 62]))).toEqual({ bpm: 62, rr: [] });
  });

  it('reads a 16-bit heart rate', () => {
    expect(parseHeartRateMeasurement(view([0x01, 0x2c, 0x01])).bpm).toBe(300);
  });

  it('reads RR intervals, skipping energy expended', () => {
    // flags: RR present (0x10) + energy (0x08); bpm 60; energy 0x0000; RR 1024/1024 s and 512/1024 s
    const r = parseHeartRateMeasurement(view([0x18, 60, 0x00, 0x00, 0x00, 0x04, 0x00, 0x02]));
    expect(r).toEqual({ bpm: 60, rr: [1000, 500] });
  });
});

describe('heart rate per hold', () => {
  const phases: Phase[] = [
    { type: 'tidal_breathing', duration: 10, description: 'Tidal Breathing (00:10)' },
    { type: 'hold', duration: 30, description: 'Easy Hold 1/1 (00:30)' },
    { type: 'cooldown', duration: 10, description: 'Cool-down' }
  ];
  const samples: HrSample[] = [
    { t: 1, bpm: 70, phase: 0 },
    { t: 11, bpm: 72, phase: 1 },
    { t: 20, bpm: 58, phase: 1 },
    { t: 30, bpm: 61, phase: 1 },
    { t: 41, bpm: 75, phase: 2 }
  ];

  it('gives start, lowest and end heart rate for each hold', () => {
    expect(summariseHolds(samples, phases)).toEqual([{
      phase: 1, description: 'Easy Hold 1/1 (00:30)', planned: 30, actual: 19,
      startBpm: 72, minBpm: 58, endBpm: 61, minAt: 9
    }]);
  });

  it('builds a record and a CSV row per reading', () => {
    const rec = buildRecord(new Date('2026-12-10T18:00:00Z'), 'Gentle Re-entry', 'HRM-Pro', phases, samples);
    expect(rec.minBpm).toBe(58);
    expect(rec.maxBpm).toBe(75);
    const csv = recordToCsv(rec).trim().split('\n');
    expect(csv).toHaveLength(samples.length + 1);
    expect(csv[2]).toBe('11.0,72,1,hold,"Easy Hold 1/1 (00:30)",');
  });
});

describe('Gentle Re-entry session', () => {
  it('without a recent max hold, has fixed holds from 1:00 to 2:30 whatever the profile max, then a max hold', () => {
    const at60 = parseSessionPhases('Gentle Re-entry', SESSION_TEMPLATES['Gentle Re-entry'], 60);
    const at400 = parseSessionPhases('Gentle Re-entry', SESSION_TEMPLATES['Gentle Re-entry'], 400);
    const holds = (ps: Phase[]) => ps.filter((p) => p.type === 'hold').map((p) => p.duration);
    expect(holds(at60)).toEqual([60, 75, 90, 105, 120, 135, 150]);
    expect(holds(at400)).toEqual(holds(at60));
    expect(at60[0].type).toBe('tidal_breathing');
    const n = at60.length;
    expect(at60[n - 1].type).toBe('cooldown');
    expect(at60[n - 2]).toMatchObject({ type: 'max_hold', duration: 0 });
    expect(at60[n - 3]).toMatchObject({ type: 'rest', duration: 180 });
  });

  it('scales the holds from 25% to 60% of a recent max hold, in 5 s steps', () => {
    const holds = (recent: number) =>
      parseSessionPhases('Gentle Re-entry', SESSION_TEMPLATES['Gentle Re-entry'], 999, { recentMaxHold: recent })
        .filter((p) => p.type === 'hold')
        .map((p) => p.duration);
    expect(holds(240)).toEqual([60, 75, 90, 100, 115, 130, 145]);
    expect(holds(300)).toEqual([75, 95, 110, 130, 145, 165, 180]);
    expect(holds(40)).toEqual([15, 15, 15, 15, 20, 20, 25]);
    expect(holds(0)).toEqual([60, 75, 90, 105, 120, 135, 150]);
  });
});

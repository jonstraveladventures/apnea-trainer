import { parseCustomSession, parseComfortableCo2Training, MIN_PROGRESSIVE_DURATION } from '../sessionParsers';
import { CustomPhase, CustomSession } from '../../types';
import { mergeTemplates } from '../../hooks/useSessionTemplates';
import { SESSION_TEMPLATES } from '../../config/sessionTemplates';
import { parseHoldInput } from '../../components/progress/SessionHistory';

const phase = (p: Partial<CustomPhase>): CustomPhase => ({
  id: 1, type: 'hold', duration: 60, durationType: 'fixed', progressiveChange: 0, maxHoldPercentage: 50,
  description: '', instructions: '', ...p,
});
const session = (phases: CustomPhase[]): CustomSession => ({
  name: 'Mine', description: '', phases, stretchConfirmation: false, tidalBreathingDuration: 0,
});

describe('parseCustomSession', () => {
  it('steps a progressive phase from the previous phase of its type', () => {
    const phases = parseCustomSession(session([
      phase({ type: 'hold', duration: 60 }),
      phase({ type: 'rest', duration: 120 }),
      phase({ type: 'hold', durationType: 'progressive', progressiveChange: 15 }),
      phase({ type: 'rest', durationType: 'progressive', progressiveChange: -30 }),
      phase({ type: 'hold', durationType: 'progressive', progressiveChange: 15 }),
    ]), 240);
    expect(phases.map((p) => p.duration)).toEqual([60, 120, 75, 90, 90]);
  });

  it('never makes a phase shorter than five seconds', () => {
    const phases = parseCustomSession(session([
      phase({ type: 'rest', duration: 20 }),
      phase({ type: 'rest', durationType: 'progressive', progressiveChange: -30 }),
    ]), 240);
    expect(phases[1].duration).toBe(MIN_PROGRESSIVE_DURATION);
  });

  it('uses the fixed duration for a progressive phase with nothing before it, and takes shares of the max hold', () => {
    const phases = parseCustomSession(session([
      phase({ type: 'hold', duration: 45, durationType: 'progressive', progressiveChange: 10 }),
      phase({ type: 'hold', durationType: 'maxHold', maxHoldPercentage: 50 }),
      phase({ type: 'hold', durationType: 'progressive', progressiveChange: 10 }),
    ]), 240);
    expect(phases.map((p) => p.duration)).toEqual([45, 120, 130]);
  });

  it('adds the stretch check and tidal breathing when asked', () => {
    const s = { ...session([phase({})]), stretchConfirmation: true, tidalBreathingDuration: 90 };
    expect(parseCustomSession(s, 240).map((p) => p.type)).toEqual(['stretch_confirmation', 'tidal_breathing', 'hold']);
  });
});

describe('mergeTemplates', () => {
  it('lays a profile\'s edits over the built-in templates and ignores unknown types', () => {
    const merged = mergeTemplates({ 'O₂ Tolerance': { holdCount: 6 }, 'Not a session': { holdCount: 1 } });
    expect(merged['O₂ Tolerance']).toEqual({ ...SESSION_TEMPLATES['O₂ Tolerance'], holdCount: 6 });
    expect(merged['Comfortable CO₂ Training']).toBe(SESSION_TEMPLATES['Comfortable CO₂ Training']);
    expect(merged['Not a session']).toBeUndefined();
    expect(mergeTemplates(undefined)).toBe(SESSION_TEMPLATES);
  });
});

describe('parseHoldInput', () => {
  it('reads m:ss, plain seconds and empty', () => {
    expect(parseHoldInput('3:45')).toBe(225);
    expect(parseHoldInput(' 4:05 ')).toBe(245);
    expect(parseHoldInput('135')).toBe(135);
    expect(parseHoldInput('')).toBeNull();
    expect(parseHoldInput('3:75')).toBeUndefined();
    expect(parseHoldInput('abc')).toBeUndefined();
  });
});

describe('Comfortable CO₂ Training with edited rounds', () => {
  it('numbers holds and rests by the rounds set, and repeats the last rest when the pattern is short', () => {
    const phases = parseComfortableCo2Training({ ...SESSION_TEMPLATES['Comfortable CO₂ Training'], holdCount: 9, restPattern: [120, 90] }, 240);
    const holds = phases.filter((p) => p.type === 'hold');
    const rests = phases.filter((p) => /^Rest /.test(p.description));
    expect(holds.map((p) => p.description.split(' (')[0])).toEqual(
      Array.from({ length: 9 }, (_, i) => `Comfortable Hold ${i + 1}/9`)
    );
    expect(rests.map((p) => p.duration)).toEqual([120, 90, 90, 90, 90, 90, 90, 90]);
    expect(rests[7].description.startsWith('Rest 8/8')).toBe(true);
  });
});

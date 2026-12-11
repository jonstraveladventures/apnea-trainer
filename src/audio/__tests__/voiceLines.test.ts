import { cueSentence, cueSentences, spokenPhaseName, numberToWords, COUNTDOWN_SENTENCE } from '../voiceLines';
import { allVoiceSentences } from '../allVoiceSentences';
import { UP_NEXT_MIN_PHASE, upNextContext } from '../upNext';
import voiceManifest from '../voiceManifest.json';
import { SESSION_TEMPLATES } from '../../config/sessionTemplates';
import { parseSessionPhases } from '../../utils/sessionParsers';
import * as fs from 'fs';
import * as path from 'path';

describe('spoken phrases', () => {
  it('speaks phase names as words, without timings', () => {
    expect(spokenPhaseName('Comfortable Hold 3/7 (01:36)')).toBe('comfortable hold, three out of seven');
    expect(spokenPhaseName('CO₂ Tolerance Hold 1/3')).toBe('C O two tolerance hold, one out of three');
    expect(spokenPhaseName('O₂ Hold 2/5 (65% of max - 02:36)')).toBe('O two hold, two out of five');
    expect(spokenPhaseName('50% of max (02:00)')).toBe('hold at fifty percent of max');
    expect(spokenPhaseName('Breathe-up (03:00)')).toBe('breathe up');
  });

  it('builds the cue sentences', () => {
    expect(cueSentence('phaseStart', { phaseDescription: 'Max Hold 1/2' })).toBe('Begin max hold, one out of two.');
    expect(cueSentence('phaseEnd', { phaseDescription: 'Max Hold 1/2' })).toBe('Max hold, one out of two, complete.');
    expect(cueSentence('minuteMark', { minutes: 1 })).toBe('One minute.');
    expect(cueSentence('minuteMark', { minutes: 21 })).toBe('Twenty one minutes.');
    expect(cueSentence('minuteMark', { minutes: 0 })).toBe('');
  });

  it('spells numbers', () => {
    expect(numberToWords(0)).toBe('zero');
    expect(numberToWords(45)).toBe('forty five');
    expect(numberToWords(105)).toBe('one hundred and five');
  });
});

describe('voice recordings', () => {
  const manifest = voiceManifest as { countdown: string; sentences: Record<string, string> };
  const voiceDir = path.join(__dirname, '../../../public/voice');

  it('has a recording for every sentence the built-in sessions can say', () => {
    const missing = allVoiceSentences().filter((s) => !manifest.sentences[s]);
    expect(missing).toEqual([]);
  });

  it('covers every phase of every built-in session, at any max hold', () => {
    for (const [type, template] of Object.entries(SESSION_TEMPLATES)) {
      for (const maxHold of [45, 150, 400]) {
        for (const phase of parseSessionPhases(type, template, maxHold)) {
          for (const cue of ['phaseStart', 'phaseEnd'] as const) {
            const sentence = cueSentence(cue, { phaseDescription: phase.description });
            expect(manifest.sentences[sentence]).toBeDefined();
          }
        }
      }
    }
  });

  it('has every listed file on disk, and the countdown', () => {
    const files = [manifest.countdown, ...Object.values(manifest.sentences)];
    expect(files.filter((f) => !fs.existsSync(path.join(voiceDir, f)))).toEqual([]);
    expect(manifest.sentences[COUNTDOWN_SENTENCE]).toBeUndefined();
  });

  it('announces every Gentle Re-entry hold from a recording, whatever the recent max', () => {
    const template = SESSION_TEMPLATES['Gentle Re-entry'];
    for (let recent = 40; recent <= 600; recent += 7) {
      const phases = parseSessionPhases('Gentle Re-entry', template, 240, { recentMaxHold: recent });
      phases.forEach((phase, i) => {
        if (i === 0 || phases[i - 1].duration < UP_NEXT_MIN_PHASE) return;
        expect(manifest.sentences[cueSentence('upNext', upNextContext(phase))]).toBeDefined();
      });
    }
  });

  it('lists exactly the sentences the app can say, with no stray files', () => {
    expect(Object.keys(manifest.sentences).sort()).toEqual([...allVoiceSentences()].sort());
    const listed = new Set([manifest.countdown, 'index.json', ...Object.values(manifest.sentences)]);
    expect(fs.readdirSync(voiceDir).filter((f) => !listed.has(f))).toEqual([]);
  });

  it('the service worker index matches the app manifest', () => {
    const index = JSON.parse(fs.readFileSync(path.join(voiceDir, 'index.json'), 'utf8'));
    expect(index).toEqual(voiceManifest);
  });
});

describe('next-phase announcement', () => {
  const { cueSentence } = require('../voiceLines');
  it('names the length and kind of the coming phase', () => {
    expect(cueSentence('upNext', { phaseDescription: 'Easy Hold 5/7 (02:00)', phaseType: 'hold', phaseDuration: 120 }))
      .toBe('Two minute hold in fifteen seconds.');
    expect(cueSentence('upNext', { phaseDescription: 'Easy Hold 2/7 (01:15)', phaseType: 'hold', phaseDuration: 75 }))
      .toBe('One minute fifteen hold in fifteen seconds.');
    expect(cueSentence('upNext', { phaseDescription: 'Recovery Breathing 3/7 (02:00)', phaseType: 'rest', phaseDuration: 120 }))
      .toBe('Two minute recovery breathing in fifteen seconds.');
    expect(cueSentence('upNext', { phaseDescription: 'Max Hold', phaseType: 'max_hold', phaseDuration: 0 }))
      .toBe('Max hold in fifteen seconds.');
    expect(cueSentence('upNext', { phaseDescription: 'Cool-down (3 min)', phaseType: 'cooldown', phaseDuration: 180 }))
      .toBe('Three minute cool down in fifteen seconds.');
  });
});

describe('custom session phases', () => {
  const recorded = (voiceManifest as { sentences: Record<string, string> }).sentences;
  const said = (type: 'phaseStart' | 'phaseEnd', description: string) =>
    cueSentences(type, { phaseDescription: description }).find((s) => recorded[s]);

  it('falls back from a custom name to a recorded line', () => {
    expect(cueSentences('phaseStart', { phaseDescription: 'Easy Hold 1/6 (01:30)' })).toEqual([
      'Begin easy hold, one out of six.', 'Begin easy hold.', 'Begin hold.', 'Begin.',
    ]);
  });

  it('says every phase of a typical custom session in the recorded voice', () => {
    const phases = ['Easy Hold 1/6 (01:30)', 'Recovery Breathing 1/5 (02:00)', 'Cool-down (2 min)',
      'Tidal Breathing (03:00)', 'My Own Hold', 'Rest Phase', 'Max Hold'];
    for (const d of phases) {
      expect(said('phaseStart', d)).toBeDefined();
      expect(said('phaseEnd', d)).toBeDefined();
    }
    expect(said('phaseStart', 'Easy Hold 1/6 (01:30)')).toBe('Begin hold.');
    expect(said('phaseEnd', 'Recovery Breathing 1/5 (02:00)')).toBe('Recovery breathing complete.');
  });

  it('keeps a recorded full name when there is one', () => {
    expect(said('phaseStart', 'Easy Hold 1/7 (01:00)')).toBe('Begin easy hold, one out of seven.');
  });
});

import { SESSION_TEMPLATES } from '../config/sessionTemplates';
import { parseSessionPhases, GENTLE_HOLD_STEP, GENTLE_MIN_HOLD } from '../utils/sessionParsers';
import {
  cueSentence,
  COUNTDOWN_SENTENCE,
  GENERIC_PHASE_NAMES,
  MAX_RECORDED_MINUTES,
  SESSION_COMPLETE_SENTENCE,
  VOICE_PREVIEW_SENTENCE
} from './voiceLines';
import { UP_NEXT_MIN_PHASE, upNextContext } from './upNext';
import { allGuidedLines } from './guidedScripts';

/**
 * Every sentence the app can say with the built-in sessions at their default
 * settings, plus the minute marks, the session end and the settings preview.
 * The countdown is recorded separately (word by word) and is not listed.
 * Phase names don't depend on the max hold (timings are not spoken), so one
 * max hold covers them all.
 */
export function allVoiceSentences(): string[] {
  const sentences = new Set<string>();
  for (const [type, template] of Object.entries(SESSION_TEMPLATES)) {
    const phases = parseSessionPhases(type, template, 240);
    phases.forEach((phase, i) => {
      sentences.add(cueSentence('phaseStart', { phaseDescription: phase.description }));
      sentences.add(cueSentence('phaseEnd', { phaseDescription: phase.description }));
      const prev = phases[i - 1];
      if (prev && prev.duration >= UP_NEXT_MIN_PHASE) {
        sentences.add(cueSentence('upNext', upNextContext(phase)));
      }
    });
  }
  // Gentle Re-entry's holds scale with the recent max hold in 5 s steps, so
  // every hold length up to six minutes (60% of a ten-minute max) is recorded.
  for (let s = GENTLE_MIN_HOLD; s <= 360; s += GENTLE_HOLD_STEP) {
    sentences.add(cueSentence('upNext', { phaseDescription: 'Easy Hold', phaseType: 'hold', phaseDuration: s }));
  }
  for (let m = 1; m <= MAX_RECORDED_MINUTES; m++) {
    sentences.add(cueSentence('minuteMark', { minutes: m }));
  }
  allGuidedLines().forEach((line) => sentences.add(line));
  sentences.add(SESSION_COMPLETE_SENTENCE);
  sentences.add(VOICE_PREVIEW_SENTENCE);
  sentences.add(cueSentence('phaseStart', {}));
  sentences.add(cueSentence('phaseEnd', {}));
  // Plain fallbacks, so a custom session's phases are said in the recorded voice.
  for (const name of GENERIC_PHASE_NAMES) {
    sentences.add(cueSentence('phaseStart', { phaseDescription: name }));
    sentences.add(cueSentence('phaseEnd', { phaseDescription: name }));
  }
  sentences.delete(COUNTDOWN_SENTENCE);
  sentences.delete('');
  return Array.from(sentences).sort();
}

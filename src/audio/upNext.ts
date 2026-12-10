import { Phase } from '../types/index';
import { CueContext } from './voiceLines';

/** Seconds before a phase ends at which the next one is announced. */
export const UP_NEXT_SECONDS = 15;
/** Phases shorter than this get no announcement (it would clash with the start cue). */
export const UP_NEXT_MIN_PHASE = 25;

/**
 * Lengths are announced in whole seconds as the template has them. The max
 * hold's percentage-based warm-ups depend on the max hold, so only phases
 * whose length doesn't (holds in fixed tables, rests, breathing) have
 * recordings; any other sentence falls back to the device's voice.
 */
export const upNextContext = (next: Phase): CueContext => ({
  phaseDescription: next.description,
  phaseType: String(next.type),
  phaseDuration: next.duration
});

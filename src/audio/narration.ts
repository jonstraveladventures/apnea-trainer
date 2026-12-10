import voiceManifest from './voiceManifest.json';
import { Phase } from '../types';
import { GuidedLine, guideOf, scheduleGuide } from './guidedScripts';

const LENGTHS: Record<string, number> = (voiceManifest as { lengths?: Record<string, number> }).lengths || {};
const cache = new Map<string, GuidedLine[]>();

/** The narration lines of a phase and when each is spoken; [] for a phase with no narration. */
export function phaseNarration(phase: Phase | undefined): GuidedLine[] {
  const id = guideOf(phase);
  if (!phase || !id) return [];
  const key = `${id}:${phase.duration}`;
  let lines = cache.get(key);
  if (!lines) {
    lines = scheduleGuide(id, phase.duration, (t) => LENGTHS[t]);
    cache.set(key, lines);
  }
  return lines;
}

/** The line being spoken, or last spoken, at `phaseTime` seconds into the phase. */
export function currentNarration(phase: Phase | undefined, phaseTime: number): string | null {
  let text: string | null = null;
  for (const line of phaseNarration(phase)) {
    if (line.at > phaseTime) break;
    text = line.text;
  }
  return text;
}

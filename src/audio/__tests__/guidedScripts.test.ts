import voiceManifest from '../voiceManifest.json';
import { allGuidedLines, GUIDED_SCRIPTS, GUIDE_END_MARGIN, GuidedScriptId, guideOf, scheduleGuide } from '../guidedScripts';
import { phaseNarration } from '../narration';
import { SESSION_TEMPLATES } from '../../config/sessionTemplates';
import { parseSessionPhases } from '../../utils/sessionParsers';

const manifest = voiceManifest as { sentences: Record<string, string>; lengths: Record<string, number> };
const lengthOf = (t: string) => manifest.lengths[t];
const IDS = Object.keys(GUIDED_SCRIPTS) as GuidedScriptId[];

/** Lines start in order, each after the one before has finished, and all end before the "up next" cue. */
const expectClear = (lines: { at: number; text: string }[], duration: number) => {
  lines.forEach((line, i) => {
    if (i > 0) {
      const prev = lines[i - 1];
      expect(line.at).toBeGreaterThanOrEqual(prev.at + lengthOf(prev.text) + 1);
    }
  });
  const last = lines[lines.length - 1];
  if (last) expect(last.at + lengthOf(last.text)).toBeLessThanOrEqual(duration - GUIDE_END_MARGIN);
};

describe('guided narration', () => {
  it('has a recording, with its length, for every line', () => {
    for (const line of allGuidedLines()) {
      expect(manifest.sentences[line]).toBeDefined();
      expect(manifest.lengths[line]).toBeGreaterThan(0);
    }
  });

  it('speaks every line at the default phase lengths, without overlaps', () => {
    for (const id of IDS) {
      const { nominal } = GUIDED_SCRIPTS[id];
      const lines = scheduleGuide(id, nominal, lengthOf);
      expect(lines.map((l) => l.text)).toEqual(GUIDED_SCRIPTS[id].blocks.flatMap((b) => b.lines));
      expectClear(lines, nominal);
    }
  });

  it('fits phases from two to thirty minutes without overlaps, keeping the opening', () => {
    for (const id of IDS) {
      for (let duration = 120; duration <= 1800; duration += 15) {
        const lines = scheduleGuide(id, duration, lengthOf);
        expectClear(lines, duration);
        expect(lines[0].text).toBe(GUIDED_SCRIPTS[id].blocks[0].lines[0]);
      }
    }
  });

  it('keeps every priority-one block when the phase is at least half its default length', () => {
    for (const id of IDS) {
      const { nominal, blocks } = GUIDED_SCRIPTS[id];
      const must = blocks.filter((b) => b.priority === 1).flatMap((b) => b.lines);
      const spoken = scheduleGuide(id, Math.round(nominal / 2), lengthOf).map((l) => l.text);
      for (const line of must) expect(spoken).toContain(line);
    }
  });

  it('narrates the visualisation, mindfulness and muscle relaxation of Mental + Technique', () => {
    const phases = parseSessionPhases('Mental + Technique', SESSION_TEMPLATES['Mental + Technique'], 240);
    const guided = phases.filter((p) => guideOf(p)).map((p) => [p.description.replace(/ \(.*/, ''), guideOf(p)]);
    expect(guided).toEqual([
      ['Guided Visualization', 'visualization'],
      ['Mindfulness Breathing', 'mindfulness'],
      ['Progressive Muscle Relaxation', 'relaxation'],
    ]);
    const holds = phases.filter((p) => p.type === 'hold');
    expect(holds.every((p) => phaseNarration(p).length === 0)).toBe(true);
  });
});

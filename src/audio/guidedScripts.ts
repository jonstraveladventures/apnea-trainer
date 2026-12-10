import { Phase } from '../types';

/**
 * Narration for the Mental + Technique session's guided phases: the
 * visualisation, the mindfulness breathing and the muscle relaxation. Each script is
 * written for a phase of its nominal length; for a longer or shorter phase the
 * blocks are spread or squeezed in proportion, and blocks that would then run
 * into each other are left out, least needed first.
 *
 * Every line is recorded (scripts/make_voice.py, through allVoiceSentences.ts),
 * and the recordings' lengths in the voice manifest are used to keep lines
 * from overlapping. Narration stops before the "up next" cue, 15 s before the
 * phase ends.
 */

export type GuidedScriptId = 'visualization' | 'mindfulness' | 'relaxation';

interface Block {
  /** Start, in seconds into a phase of the script's nominal length. */
  at: number;
  /** 1: keep whenever it fits; 2: leave out first when the phase is short. */
  priority: 1 | 2;
  /** Lines spoken in turn. */
  lines: string[];
  /** Silence after each line before the next one in the block, in seconds (default 2). */
  pauses?: number[];
}

interface GuidedScript {
  nominal: number;
  blocks: Block[];
}

/** A tense-and-release pair: five seconds of tension after the instruction ends. */
const squeeze = (at: number, tense: string, release: string): Block => ({
  at,
  priority: 2,
  lines: [tense, release],
  pauses: [5],
});

export const GUIDED_SCRIPTS: Record<GuidedScriptId, GuidedScript> = {
  visualization: {
    nominal: 900,
    blocks: [
      { at: 5, priority: 1, lines: ['Close your eyes and let your body settle. Keep breathing normally through your nose. Nothing in this exercise asks you to hold your breath. The dive happens only in your mind.'] },
      { at: 35, priority: 2, lines: ['Let your breathing slow down on its own. Let each breath out be a little longer than the breath in.'] },
      { at: 70, priority: 2, lines: ['Feel the weight of your body. With every breath out, let it grow a little heavier.'] },
      { at: 105, priority: 2, lines: ['Soften your forehead. Let your eyes rest. Unclench your jaw and let your tongue lie loose.'] },
      { at: 140, priority: 2, lines: ['Let your shoulders drop away from your ears. Let your hands lie open.'] },
      { at: 175, priority: 1, lines: ['Now picture yourself floating face down on calm, clear water. The sun is warm on your back. Your buddy floats beside you, watching.'] },
      { at: 215, priority: 2, lines: ['Feel the water holding you up. There is nothing to do. Just float and breathe.'] },
      { at: 255, priority: 1, lines: ['Picture your last breath before the dive: full, but never forced. Then a smooth duck dive, and you slip below the surface.'] },
      { at: 295, priority: 1, lines: ['Feel the cool water on your face. That coolness starts the dive reflex. Your heart slows, and your body saves its oxygen.'] },
      { at: 335, priority: 2, lines: ['Kick gently down beside the line. Equalise early and easily. Every movement is slow and smooth.'] },
      { at: 375, priority: 1, lines: ['As you go deeper, the water begins to draw you down. Stop kicking. Let yourself sink.'] },
      { at: 415, priority: 2, lines: ['Your body is heavy and quiet. Your face is soft. Your thoughts are slow. You are falling gently through blue water.'] },
      { at: 460, priority: 2, lines: ['Feel the pressure wrap around you like a gentle hug. Your chest softens and gives way to it. There is nothing to fight.'] },
      { at: 505, priority: 1, lines: ['Below you, the bottom plate comes into view. Reach out, take the tag, and turn without hurry.'] },
      { at: 545, priority: 2, lines: ['Begin the swim back up. Long, easy kicks. Look along the line, not up at the surface.'] },
      { at: 585, priority: 1, lines: ['The urge to breathe arrives. Notice it calmly. It is only a signal, and you have time.'] },
      { at: 625, priority: 2, lines: ['Perhaps a contraction comes, a gentle squeeze in your belly. Let it pass through you like a wave, and stay relaxed.'] },
      { at: 665, priority: 2, lines: ['The water grows brighter above you. Your buddy is coming down to meet you.'] },
      { at: 705, priority: 1, lines: ['You reach the surface. Take your recovery breaths: breathe in, hold for a moment with gentle pressure, then breathe out. Three times.'] },
      { at: 750, priority: 1, lines: ['Then the okay sign, and say: I am okay. You feel clear, calm and strong.'] },
      { at: 790, priority: 1, lines: ['Let the picture fade. Come back to your breathing here, slow and even.'] },
      { at: 830, priority: 2, lines: ['Notice what you are lying or sitting on, and the sounds around you. Keep your eyes closed for a few more breaths.'] },
    ],
  },
  mindfulness: {
    nominal: 600,
    blocks: [
      { at: 5, priority: 1, lines: ['Sit or lie comfortably and close your eyes. For the next few minutes, you will simply watch your breathing, without changing it.'] },
      { at: 40, priority: 1, lines: ['Notice where you feel the breath most clearly. The cool air at your nostrils, or the gentle rise and fall of your belly.'] },
      { at: 80, priority: 2, lines: ['Let the breath come and go on its own. There is no right way to breathe here. Just notice each one.'] },
      { at: 120, priority: 2, lines: ['Feel the small pause at the end of each breath out. Let it rest there, without holding.'] },
      { at: 160, priority: 1, lines: ['Your mind will wander. That is normal. When you notice it has drifted, gently bring your attention back to the breath.'] },
      { at: 205, priority: 2, lines: ['If a thought arrives, you can label it quietly: thinking. Then return to the next breath.'] },
      { at: 250, priority: 2, lines: ['Let your belly stay soft. Let your shoulders stay heavy. Each breath out lets go a little more.'] },
      { at: 295, priority: 1, lines: ['Notice any sensations in your body without judging them. Warmth, tingling, stillness. Let them be as they are.'] },
      { at: 340, priority: 2, lines: ['If you feel restless, notice that too. Restlessness is just another sensation, and it passes.'] },
      { at: 385, priority: 2, lines: ['Come back to the breath. In, and out. Nothing to achieve, nowhere to go.'] },
      { at: 430, priority: 2, lines: ['This calm attention is what you bring into a long hold: noticing each sensation, and letting it pass.'] },
      { at: 480, priority: 1, lines: ['Let your attention widen now, to your whole body breathing, and the space around you.'] },
      { at: 530, priority: 1, lines: ['Stay with this quiet for the last few breaths. Keep your eyes closed for the relaxation to come.'] },
    ],
  },
  relaxation: {
    nominal: 600,
    blocks: [
      { at: 5, priority: 1, lines: ['Get comfortable and close your eyes. You will tense one part of your body at a time, then let it go. Use about half your strength, never enough to hurt, and keep breathing throughout.'] },
      squeeze(40, 'Make fists with both hands, and squeeze.', 'And let go. Let your fingers uncurl, and feel the difference.'),
      squeeze(78, 'Bend your elbows and tighten your upper arms.', 'And release. Let your arms fall heavy.'),
      squeeze(116, 'Raise your eyebrows high, and wrinkle your forehead.', 'And let go. Let your forehead go smooth.'),
      squeeze(154, 'Squeeze your eyes shut tightly.', 'And relax. Let your eyelids rest softly.'),
      squeeze(192, 'Press your teeth together, and close your lips firmly.', 'And let go. Let your jaw hang loose, lips slightly apart.'),
      squeeze(230, 'Gently press your head back.', 'And release. Let your neck soften.'),
      squeeze(268, 'Lift your shoulders up towards your ears.', 'And drop them. Feel them sink down and widen.'),
      squeeze(306, 'Draw your shoulder blades together, and lift your chest.', 'And release. Let your chest soften and your back spread out.'),
      squeeze(344, 'Tighten your stomach, as if bracing for a push.', 'And let go. Let your belly rise and fall freely as you breathe.'),
      squeeze(382, 'Tighten your buttocks and thighs.', 'And release. Feel your legs grow heavy.'),
      squeeze(420, 'Pull your toes up towards your shins, and tighten your calves.', 'And let go. Let your feet fall loose.'),
      squeeze(458, 'Gently curl your toes, and squeeze.', 'And release. Let your toes spread and relax.'),
      { at: 500, priority: 1, lines: ['Now scan your whole body, from your head down to your toes. Wherever you still hold tension, breathe into it, and let it go.'] },
      { at: 540, priority: 1, lines: ['Stay with this heaviness. Your body is loose, warm and still.'] },
    ],
  },
};

/** Every narration line, for the recording script. */
export function allGuidedLines(): string[] {
  return Object.values(GUIDED_SCRIPTS).flatMap((s) => s.blocks.flatMap((b) => b.lines));
}

/** The script a phase is narrated with, if any. */
export function guideOf(phase: Phase | undefined): GuidedScriptId | undefined {
  if (!phase) return undefined;
  if (phase.guide) return phase.guide;
  return phase.type === 'visualization' ? 'visualization' : undefined;
}

export interface GuidedLine {
  /** Whole seconds into the phase. */
  at: number;
  text: string;
}

/** Narration must be finished this many seconds before the phase ends (the "up next" cue is at 15). */
export const GUIDE_END_MARGIN = 18;
/** Silence kept between one block's last line and the next block. */
const BLOCK_GAP = 3;
/** Speaking rate assumed for a line with no recording. */
const SECONDS_PER_WORD = 0.45;

/**
 * When each line of a script is spoken in a phase of `duration` seconds.
 * `lengthOf` gives a line's recorded length in seconds.
 */
export function scheduleGuide(
  id: GuidedScriptId,
  duration: number,
  lengthOf: (text: string) => number | undefined = () => undefined,
): GuidedLine[] {
  const script = GUIDED_SCRIPTS[id];
  if (!script || duration <= 0) return [];
  const length = (t: string) => lengthOf(t) ?? t.split(/\s+/).length * SECONDS_PER_WORD;
  const end = duration - GUIDE_END_MARGIN;
  const scale = end / (script.nominal - GUIDE_END_MARGIN);

  // Lay out each block from its scaled start.
  const laid = script.blocks.map((block, index) => {
    const start = Math.max(1, Math.round(block.at * scale));
    const lines: GuidedLine[] = [];
    let t = start;
    block.lines.forEach((text, i) => {
      lines.push({ at: t, text });
      t = Math.ceil(t + length(text) + (block.pauses?.[i] ?? 2));
    });
    const finish = lines[lines.length - 1].at + length(block.lines[block.lines.length - 1]);
    return { index, priority: block.priority, start, finish, lines };
  });

  // Place the blocks that must stay first, then the rest, wherever they fit.
  const placed: typeof laid = [];
  const fits = (b: (typeof laid)[number]) =>
    b.finish <= end &&
    placed.every((p) => b.finish + BLOCK_GAP <= p.start || p.finish + BLOCK_GAP <= b.start);
  for (const priority of [1, 2]) {
    for (const b of laid) if (b.priority === priority && fits(b)) placed.push(b);
  }
  return placed.sort((a, b) => a.index - b.index).flatMap((b) => b.lines);
}

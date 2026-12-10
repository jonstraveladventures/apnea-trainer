import { CustomSession, Phase, SessionTemplate } from '../types/index';
import { formatTime } from './trainingLogic';

// Helper function to add common phases (stretch confirmation, tidal breathing, cooldown)
export const addCommonPhases = (phases: Phase[], template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const newPhases = [...phases];

  // Add stretch confirmation phase for all sessions if enabled
  if (template.stretchConfirmation) {
    newPhases.push({
      type: 'stretch_confirmation',
      duration: 0,
      description: 'Stretch Confirmation'
    });
  }

  // Add tidal breathing phase for all sessions if enabled
  if (template.tidalBreathingDuration) {
    newPhases.push({
      type: 'tidal_breathing',
      duration: template.tidalBreathingDuration,
      description: `Tidal Breathing (${formatTime(template.tidalBreathingDuration)})`,
      isTidalBreathing: true
    });
  }

  return newPhases;
};

// Helper function to add cooldown phase
export const addCooldownPhase = (phases: Phase[]): Phase[] => {
  const newPhases = [...phases];
  if (newPhases.length > 0) {
    newPhases.push({
      type: 'cooldown',
      duration: 180,
      description: 'Cool-down (3 min)'
    });
  }
  return newPhases;
};

// Session-specific parsers
export const parseMaximalBreathHoldTraining = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Evidence-based maximal breath-hold training
  const maximalAttempts = template.maximalAttempts || 3;
  const maximalRestDuration = template.restDuration || 240; // 3-4 minute rest periods

  // Relaxed breathe-up before the first attempt
  if (template.preparationDuration) {
    phases.push({
      type: 'breathing',
      duration: template.preparationDuration,
      description: `Breathe-up (${formatTime(template.preparationDuration)})`,
      instructions: 'Slow, relaxed breathing with long exhales. Let your heart rate settle before the first attempt.'
    });
  }

  for (let i = 0; i < maximalAttempts; i++) {
    phases.push({
      type: 'max_hold',
      duration: 0, // Maximal holds are indefinite (user stops when needed)
      description: `Maximal Breath-Hold Attempt ${i + 1}/${maximalAttempts}`,
      isMaximalHold: true,
      isMaxHold: true,
      instructions: 'Perform a maximal breath-hold. Stop at first sign of discomfort or when you reach your limit.'
    });

    if (i < maximalAttempts - 1) {
      phases.push({
        type: 'rest',
        duration: maximalRestDuration,
        description: `Rest ${i + 1}/${maximalAttempts - 1} (${formatTime(maximalRestDuration)})`,
        isMaximalRest: true
      });
    }
  }

  // Add recovery phase
  if (template.recoveryDuration) {
    phases.push({
      type: 'recovery',
      duration: template.recoveryDuration,
      description: `Recovery (${formatTime(template.recoveryDuration)})`,
      isMaximalRecovery: true
    });
  }

  return phases;
};

export const parseCo2Table = (template: SessionTemplate, maxHoldSeconds: number, descriptionPrefix: string = 'CO₂'): Phase[] => {
  const phases: Phase[] = [];

  const holdCount = template.holdCount || 5;
  const holdStart = template.holdStartDuration || 45;
  const holdIncrease = template.holdIncrease || 15;
  const restDuration = template.restDuration || 45;

  for (let i = 0; i < holdCount; i++) {
    const holdTime = holdStart + (i * holdIncrease);
    phases.push({
      type: 'hold',
      duration: holdTime,
      description: `${descriptionPrefix} Hold ${i + 1}/${holdCount} (${formatTime(holdTime)})`
    });
    if (i < holdCount - 1) {
      phases.push({
        type: 'rest',
        duration: restDuration,
        description: `${descriptionPrefix} Rest ${i + 1}/${holdCount - 1} (${formatTime(restDuration)})`
      });
    }
  }

  return phases;
};

// Backwards-compatible aliases
export const parseTraditionalCo2Tables = (template: SessionTemplate, maxHoldSeconds: number): Phase[] =>
  parseCo2Table(template, maxHoldSeconds, 'Traditional CO₂');

export const parseCo2Tolerance = (template: SessionTemplate, maxHoldSeconds: number): Phase[] =>
  parseCo2Table(template, maxHoldSeconds, 'CO₂');

export const parseBreathControl = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Evidence-based breath control training using template
  const breathTemplate = template;
  phases.push({
    type: 'breathing',
    duration: breathTemplate.diaphragmaticDuration || 600,
    description: `Diaphragmatic Breathing (${formatTime(breathTemplate.diaphragmaticDuration || 600)})`
  });
  phases.push({
    type: 'breathing',
    duration: breathTemplate.alternateNostrilDuration || 300,
    description: `Alternate Nostril Breathing (${formatTime(breathTemplate.alternateNostrilDuration || 300)})`
  });
  if (breathTemplate.boxBreathingDuration && breathTemplate.boxBreathingDuration > 0) {
    // Single continuous box-breathing phase for a fixed duration
    phases.push({
      type: 'box',
      duration: breathTemplate.boxBreathingDuration,
      description: `Box Breathing (${formatTime(breathTemplate.boxBreathingDuration)})`
    });
  } else {
    const boxCycles = breathTemplate.boxBreathingCycles || 8;
    const totalBoxDuration = boxCycles * 16; // 4 seconds per 4 segments per cycle
    phases.push({
      type: 'box',
      duration: totalBoxDuration,
      description: `Box Breathing (${boxCycles} cycles, 4-4-4-4)`
    });
  }
  if (breathTemplate.recoveryDuration) {
    phases.push({
      type: 'recovery',
      duration: breathTemplate.recoveryDuration,
      description: `Recovery (${formatTime(breathTemplate.recoveryDuration)})`
    });
  }

  return phases;
};

export const parseO2Tolerance = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Evidence-based O₂ tolerance training with progression to 90-95%
  const o2HoldCount = template.holdCount || 5;
  const o2HoldStartPercentage = template.holdStartPercentage || 60; // Start at 60% of max hold time
  const o2HoldIncreasePercentage = template.holdIncreasePercentage || 10; // Increase by 10-15% each round
  const o2MaxHoldPercentage = template.maxHoldPercentage || 95; // Progress up to 95% of max hold time
  const o2RestDuration = template.restDuration || 180; // Fixed 3-minute rest periods

  for (let i = 0; i < o2HoldCount; i++) {
    // Calculate hold percentage for this round
    const holdPercentage = Math.min(
      o2HoldStartPercentage + (i * o2HoldIncreasePercentage),
      o2MaxHoldPercentage
    );
    const holdTime = Math.round(maxHoldSeconds * (holdPercentage / 100));

    phases.push({
      type: 'hold',
      duration: holdTime,
      description: `O₂ Hold ${i + 1}/${o2HoldCount} (${holdPercentage}% of max - ${formatTime(holdTime)})`,
      isO2Tolerance: true
    });

    if (i < o2HoldCount - 1) {
      phases.push({
        type: 'rest',
        duration: o2RestDuration,
        description: `O₂ Rest ${i + 1}/${o2HoldCount - 1} (${formatTime(o2RestDuration)})`,
        isO2Tolerance: true
      });
    }
  }

  return phases;
};

export const parseMentalTechnique = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Evidence-based mental training using template
  const mentalTemplate = template;
  phases.push({
    type: 'visualization',
    guide: 'visualization',
    duration: mentalTemplate.visualizationDuration || 900,
    description: `Guided Visualization (${formatTime(mentalTemplate.visualizationDuration || 900)})`
  });
  phases.push({
    type: 'breathing',
    guide: 'mindfulness',
    duration: mentalTemplate.mindfulnessDuration || 600,
    description: `Mindfulness Breathing (${formatTime(mentalTemplate.mindfulnessDuration || 600)})`
  });
  phases.push({
    type: 'breathing',
    guide: 'relaxation',
    duration: mentalTemplate.progressiveRelaxationDuration || 600,
    description: `Progressive Muscle Relaxation (${formatTime(mentalTemplate.progressiveRelaxationDuration || 600)})`
  });
  const mindfulHoldCount = mentalTemplate.mindfulHoldCount || 2;
  const mindfulHoldPercentage = mentalTemplate.mindfulHoldPercentage || 60;
  const recoveryDuration = mentalTemplate.recoveryDuration || 180;
  for (let i = 0; i < mindfulHoldCount; i++) {
    const holdTime = Math.round(maxHoldSeconds * (mindfulHoldPercentage / 100));
    phases.push({
      type: 'hold',
      duration: holdTime,
      description: `Mindful Hold ${i + 1}/${mindfulHoldCount} (${formatTime(holdTime)})`
    });
    if (i < mindfulHoldCount - 1) {
      phases.push({
        type: 'rest',
        duration: recoveryDuration,
        description: `Recovery ${i + 1}/${mindfulHoldCount - 1} (${formatTime(recoveryDuration)})`
      });
    }
  }

  return phases;
};

export const parseAdvancedCo2Table = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Advanced CO₂ table with decreasing rest periods
  const advancedHoldCount = template.holdCount || 5;
  const advancedHoldPercentage = template.holdPercentage || 62.5;
  const advancedRestStart = template.restStartDuration || 120;
  const advancedRestDecrease = template.restDecrease || 22.5;

  for (let i = 0; i < advancedHoldCount; i++) {
    const holdTime = Math.round(maxHoldSeconds * (advancedHoldPercentage / 100));
    phases.push({
      type: 'hold',
      duration: holdTime,
      description: `Advanced CO₂ Hold ${i + 1}/${advancedHoldCount} (${formatTime(holdTime)})`,
      isAdvancedCo2: true
    });

    if (i < advancedHoldCount - 1) {
      const restTime = Math.round(Math.max(30, advancedRestStart - (i * advancedRestDecrease)));
      phases.push({
        type: 'rest',
        duration: restTime,
        description: `Advanced CO₂ Rest ${i + 1}/${advancedHoldCount - 1} (${formatTime(restTime)})`,
        isAdvancedCo2: true
      });
    }
  }

  return phases;
};

export const parseMaxBreathHold = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Use template or default values
  const maxHoldPercentages = template.maxHoldPercentages || [25, 35, 50, 65, 100, 100];
  const warmupRest = template.warmupRestDuration || 120;
  const maxAttemptRest = template.maxAttemptRestDuration || 240;
  const maxAttemptCount = maxHoldPercentages.filter((p) => p >= 100).length;
  let maxAttemptNumber = 0;

  // Progressive warm-up holds, then indefinite max attempts, with a rest after each
  for (let i = 0; i < maxHoldPercentages.length; i++) {
    const percentage = maxHoldPercentages[i];
    const isMaxAttempt = percentage >= 100;

    if (isMaxAttempt) {
      maxAttemptNumber++;
      phases.push({
        type: 'max_hold',
        duration: 0, // Indefinite: count up so the diver can go past their previous best
        description: maxAttemptCount > 1 ? `Max Hold ${maxAttemptNumber}/${maxAttemptCount}` : 'Max Hold',
        phaseIndex: i,
        percentage,
        isMaxHold: true
      });
    } else {
      const holdDuration = Math.round(maxHoldSeconds * (percentage / 100));
      phases.push({
        type: 'hold',
        duration: holdDuration,
        description: `${percentage}% of max (${formatTime(holdDuration)})`,
        phaseIndex: i,
        percentage
      });
    }

    // Rest after every hold. Longer rest when the next hold (or the CO₂ block) follows a max attempt
    // or leads into one.
    const nextIsMax = (maxHoldPercentages[i + 1] ?? 0) >= 100;
    const restDuration = isMaxAttempt || nextIsMax ? maxAttemptRest : warmupRest;
    phases.push({
      type: 'rest',
      duration: restDuration,
      description: `Rest (${formatTime(restDuration)})`
    });
  }

  // CO₂ Tolerance Training after max holds
  const co2ToleranceSets = template.co2ToleranceSets || 3;
  const co2ToleranceHoldDuration = template.co2ToleranceHoldDuration || 45;
  const co2ToleranceRestDuration = template.co2ToleranceRestDuration || 45;

  for (let i = 0; i < co2ToleranceSets; i++) {
    phases.push({
      type: 'hold',
      duration: co2ToleranceHoldDuration,
      description: `CO₂ Tolerance Hold ${i + 1}/${co2ToleranceSets}`,
      isCo2Tolerance: true
    });

    if (i < co2ToleranceSets - 1) {
      phases.push({
        type: 'rest',
        duration: co2ToleranceRestDuration,
        description: `CO₂ Tolerance Rest ${i + 1}/${co2ToleranceSets - 1}`,
        isCo2Tolerance: true
      });
    }
  }

  return phases;
};

export const parseRecoveryFlexibility = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Recovery and flexibility training using template
  const recoveryTemplate = template;
  const diaphragmStretchCount = recoveryTemplate.diaphragmStretchCount || 3;
  const diaphragmStretchDuration = recoveryTemplate.diaphragmStretchDuration || 30;
  const sideStretchCount = recoveryTemplate.sideStretchCount || 2;
  const sideStretchDuration = recoveryTemplate.sideStretchDuration || 45;
  const boxBreathingDuration = recoveryTemplate.boxBreathingDuration || 300;

  // Diaphragm stretches
  for (let i = 0; i < diaphragmStretchCount; i++) {
    phases.push({
      type: 'stretch',
      duration: diaphragmStretchDuration,
      description: `Diaphragm Stretch ${i + 1}/${diaphragmStretchCount} (${formatTime(diaphragmStretchDuration)})`,
      isRecovery: true
    });
  }

  // Side stretches
  for (let i = 0; i < sideStretchCount; i++) {
    phases.push({
      type: 'stretch',
      duration: sideStretchDuration,
      description: `Side Stretch ${i + 1}/${sideStretchCount} (${formatTime(sideStretchDuration)})`,
      isRecovery: true
    });
  }

  // Box breathing
  phases.push({
    type: 'box',
    duration: boxBreathingDuration,
    description: `Box Breathing (${formatTime(boxBreathingDuration)})`,
    isRecovery: true
  });

  return phases;
};

export const parseComfortableCo2Training = (template: SessionTemplate, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];

  // Phase 1: Preparation (5 minutes)
  phases.push({
    type: 'breathing',
    duration: template.diaphragmaticDuration || 180,
    description: `Diaphragmatic Breathing (${formatTime(template.diaphragmaticDuration || 180)})`,
    isComfortablePreparation: true
  });
  phases.push({
    type: 'box',
    duration: template.boxBreathingDuration || 120,
    description: `Box Breathing (${formatTime(template.boxBreathingDuration || 120)})`,
    isComfortablePreparation: true
  });

  // Phase 2: Comfortable CO₂ Table (7 rounds)
  const comfortableHoldDuration = Math.round(maxHoldSeconds * (template.holdPercentage || 40) / 100);
  const restPattern = template.restPattern || [120, 105, 90, 75, 60, 75, 90];

  const rounds = template.holdCount || 7;
  for (let i = 0; i < rounds; i++) {
    phases.push({
      type: 'hold',
      duration: comfortableHoldDuration,
      description: `Comfortable Hold ${i + 1}/${rounds} (${formatTime(comfortableHoldDuration)})`,
      isComfortableCo2: true,
      stopAtContractions: true
    });

    if (i < rounds - 1) {
      // More rounds than rests in the pattern repeat its last rest.
      const rest = restPattern[Math.min(i, restPattern.length - 1)] ?? 90;
      phases.push({
        type: 'rest',
        duration: rest,
        description: `Rest ${i + 1}/${rounds - 1} (${formatTime(rest)})`,
        isComfortableCo2: true
      });
    }
  }

  // Phase 3: Recovery (5 minutes)
  phases.push({
    type: 'breathing',
    duration: 120,
    description: 'Natural Tidal Breathing (2 min)',
    isComfortableRecovery: true
  });
  phases.push({
    type: 'breathing',
    duration: 180,
    description: 'Slow-Exhale Breathing (3 min)',
    isComfortableRecovery: true
  });

  return phases;
};

/** Gentle Re-entry holds are rounded to this many seconds. */
export const GENTLE_HOLD_STEP = 5;
export const GENTLE_MIN_HOLD = 15;

/**
 * Gentle Re-entry hold lengths. With a max hold done recently they run evenly
 * from 25% to 60% of it (the template's range), rounded to 5 s, so the session
 * moves up as the max improves. Only a recent max counts, so an old or wrong
 * profile figure can't make them long; with none, the fixed holds are used.
 */
export const gentleReentryHolds = (template: SessionTemplate, recentMaxHold?: number | null): number[] => {
  const fixed = template.holdDurations && template.holdDurations.length
    ? template.holdDurations
    : [60, 75, 90, 105, 120, 135, 150];
  if (!recentMaxHold || recentMaxHold <= 0) return fixed;
  const [lo, hi] = template.holdPercentRange || [25, 60];
  const n = fixed.length;
  return fixed.map((_, i) => {
    const pct = n === 1 ? hi : lo + ((hi - lo) * i) / (n - 1);
    const seconds = Math.round((recentMaxHold * pct) / 100 / GENTLE_HOLD_STEP) * GENTLE_HOLD_STEP;
    return Math.max(GENTLE_MIN_HOLD, seconds);
  });
};

// Gentle Re-entry: easy holds for returning after a break, then one max hold.
export const parseGentleReentry = (template: SessionTemplate, recentMaxHold?: number | null): Phase[] => {
  const phases: Phase[] = [];
  const holds = gentleReentryHolds(template, recentMaxHold);
  const restDuration = template.restDuration || 120;
  const finalMax = template.finalMaxHold !== false;
  const maxRest = template.maxHoldRestDuration || 180;
  const restCount = finalMax ? holds.length : holds.length - 1;

  holds.forEach((holdTime, i) => {
    phases.push({
      type: 'hold',
      duration: holdTime,
      description: `Easy Hold ${i + 1}/${holds.length} (${formatTime(holdTime)})`,
      stopAtContractions: true
    });
    if (i < restCount) {
      const rest = finalMax && i === holds.length - 1 ? maxRest : restDuration;
      phases.push({
        type: 'rest',
        duration: rest,
        description: `Recovery Breathing ${i + 1}/${restCount} (${formatTime(rest)})`
      });
    }
  });

  if (finalMax) {
    phases.push({
      type: 'max_hold',
      duration: 0, // open-ended: the clock counts up until the hold is ended
      description: 'Max Hold',
      isMaxHold: true
    });
  }

  return phases;
};

// Main parser function that routes to specific parsers
export interface ParseOptions {
  /** Best max hold done recently (see recentBestHold); Gentle Re-entry scales from it. */
  recentMaxHold?: number | null;
}

export const parseSessionPhases = (
  sessionType: string,
  template: SessionTemplate,
  maxHoldSeconds: number,
  options: ParseOptions = {}
): Phase[] => {
  let phases: Phase[] = [];

  // Add common phases (stretch confirmation, tidal breathing) at the BEGINNING for breath-hold sessions
  if (sessionType !== 'Breath Control') {
    phases = addCommonPhases(phases, template, maxHoldSeconds);
  }

  // Route to specific parser based on session type
  switch (sessionType) {
    case 'Maximal Breath-Hold Training':
      phases = [...phases, ...parseMaximalBreathHoldTraining(template, maxHoldSeconds)];
      break;
    case 'Traditional CO₂ Tables':
      phases = [...phases, ...parseTraditionalCo2Tables(template, maxHoldSeconds)];
      break;
    case 'CO₂ Tolerance':
      phases = [...phases, ...parseCo2Tolerance(template, maxHoldSeconds)];
      break;
    case 'Breath Control':
      phases = parseBreathControl(template, maxHoldSeconds);
      break;
    case 'O₂ Tolerance':
      phases = [...phases, ...parseO2Tolerance(template, maxHoldSeconds)];
      break;
    case 'Mental + Technique':
      phases = [...phases, ...parseMentalTechnique(template, maxHoldSeconds)];
      break;
    case 'Advanced CO₂ Table':
      phases = [...phases, ...parseAdvancedCo2Table(template, maxHoldSeconds)];
      break;
    case 'Max Breath-Hold':
      phases = [...phases, ...parseMaxBreathHold(template, maxHoldSeconds)];
      break;
    case 'Recovery & Flexibility':
      phases = [...phases, ...parseRecoveryFlexibility(template, maxHoldSeconds)];
      break;
    case 'Comfortable CO₂ Training':
      phases = [...phases, ...parseComfortableCo2Training(template, maxHoldSeconds)];
      break;
    case 'Gentle Re-entry':
      phases = [...phases, ...parseGentleReentry(template, options.recentMaxHold)];
      break;
    default:
      phases.push({ type: 'hold', duration: 60, description: 'Default Hold' });
  }

  // Add cooldown phase except for Breath Control session (no cooldown requested)
  if (sessionType !== 'Breath Control') {
    phases = addCooldownPhase(phases);
  }

  return phases;
};

/** Shortest phase a progressive step can bring a custom phase down to, in seconds. */
export const MIN_PROGRESSIVE_DURATION = 5;

/**
 * The phases of a session the user built. A "progressive" phase is the
 * previous phase of the same type plus its change (for example 10 s longer
 * each time), never shorter than five seconds; a "maxHold" phase is a share
 * of the max hold.
 */
export const parseCustomSession = (session: CustomSession, maxHoldSeconds: number): Phase[] => {
  const phases: Phase[] = [];
  if (session.stretchConfirmation) {
    phases.push({
      type: 'stretch_confirmation',
      duration: 0,
      description: 'Stretch Confirmation',
      instructions: 'Please confirm that you have stretched and are in a comfortable position.'
    });
  }
  if (session.tidalBreathingDuration) {
    phases.push({
      type: 'tidal_breathing',
      duration: session.tidalBreathingDuration,
      description: `Tidal Breathing (${formatTime(session.tidalBreathingDuration)})`,
      isTidalBreathing: true,
      instructions: 'Breathe naturally and rhythmically to prepare your body.'
    });
  }

  const lastOfType: Record<string, number> = {};
  for (const phase of session.phases || []) {
    let duration = phase.duration;
    if (phase.durationType === 'progressive' && lastOfType[phase.type] !== undefined) {
      duration = Math.max(MIN_PROGRESSIVE_DURATION, lastOfType[phase.type] + (phase.progressiveChange || 0));
    } else if (phase.durationType === 'maxHold' && maxHoldSeconds) {
      duration = Math.round(((phase.maxHoldPercentage ?? 0) / 100) * maxHoldSeconds);
    }
    lastOfType[phase.type] = duration;
    phases.push({
      type: phase.type,
      duration,
      description: phase.description || `${phase.type.charAt(0).toUpperCase() + phase.type.slice(1)} Phase`,
      instructions: phase.instructions || `Complete the ${phase.type} phase.`
    });
  }
  return phases;
};

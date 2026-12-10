import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Brain,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Leaf,
  LucideIcon,
  Mountain,
  Play,
  Table2,
  Timer,
  Upload,
  TrendingUp,
  Waves,
  Wind,
  Zap
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { getAllSessionTypes, SESSION_CATEGORIES } from '../config/sessionTemplates';
import useSessionTemplates from '../hooks/useSessionTemplates';
import { exerciseInstructions } from '../utils/exerciseInstructions';
import { parseSessionPhases, parseCustomSession } from '../utils/sessionParsers';
import { holdLabel, isHoldPhase } from '../utils/phaseUtils';
import { formatTime, recentBestHold, todayISO } from '../utils/trainingLogic';
import { Session, ExerciseInstruction, CustomSessions, Phase } from '../types';
import ExerciseInstructionsModal from './modals/ExerciseInstructionsModal';
import SessionDetailsModal from './modals/SessionDetailsModal';
import CustomSessionTypeModal from './modals/CustomSessionTypeModal';

interface WeekPlanProps {
  sessions: Session[];
  onSessionUpdate: (date: string, updatedSession: Session) => void;
  onAddCustomSession: (phaseType: string) => void;
  onToggleComplete: (date: string) => void;
  currentMaxHold: number | null;
  customSessions: CustomSessions;
  onExportData?: () => void;
  onImportData?: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

interface DayInfo {
  date: string;
  label: string;
  isToday: boolean;
}

/** Colours for each kind of training. Full class names, so Tailwind keeps them. */
interface Accent {
  bar: string;
  icon: string;
  text: string;
}

const ACCENTS: Record<string, Accent> = {
  'CO₂ Training': {
    bar: 'bg-sky-500',
    icon: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    text: 'text-sky-700 dark:text-sky-300'
  },
  'O₂ Training': {
    bar: 'bg-violet-500',
    icon: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    text: 'text-violet-700 dark:text-violet-300'
  },
  'Max Training': {
    bar: 'bg-amber-500',
    icon: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    text: 'text-amber-700 dark:text-amber-300'
  },
  'Mental & Technical': {
    bar: 'bg-emerald-500',
    icon: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    text: 'text-emerald-700 dark:text-emerald-300'
  },
  'Recovery & Flexibility': {
    bar: 'bg-teal-500',
    icon: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
    text: 'text-teal-700 dark:text-teal-300'
  }
};

const DEFAULT_ACCENT: Accent = {
  bar: 'bg-gray-300 dark:bg-deep-600',
  icon: 'bg-gray-100 text-gray-600 dark:bg-deep-700 dark:text-deep-300',
  text: 'text-gray-500 dark:text-deep-400'
};

const ICONS: Record<string, LucideIcon> = {
  'Gentle Re-entry': Leaf,
  'Comfortable CO₂ Training': Waves,
  'Traditional CO₂ Tables': Table2,
  'Advanced CO₂ Table': BarChart3,
  'CO₂ Tolerance': TrendingUp,
  'O₂ Tolerance': Mountain,
  'Maximal Breath-Hold Training': Timer,
  'Max Breath-Hold': Zap,
  'Breath Control': Wind,
  'Mental + Technique': Brain,
  'Recovery & Flexibility': Activity
};

const categoryOf = (type: string): string | undefined =>
  Object.keys(SESSION_CATEGORIES).find((c) => SESSION_CATEGORIES[c].includes(type));

const accentOf = (type: string): Accent => ACCENTS[categoryOf(type) || ''] || DEFAULT_ACCENT;

const WeekPlan: React.FC<WeekPlanProps> = ({ sessions, onSessionUpdate, onAddCustomSession, onToggleComplete, currentMaxHold, customSessions, onExportData, onImportData }) => {
  const navigate = useNavigate();
  const [showCustomSessionModal, setShowCustomSessionModal] = useState<boolean>(false);
  const [showSessionDetails, setShowSessionDetails] = useState<Session | null>(null);
  const [showInstructions, setShowInstructions] = useState<boolean>(false);
  const [currentInstruction, setCurrentInstruction] = useState<ExerciseInstruction | null>(null);

  const sessionTypes = [...getAllSessionTypes(), ...Object.keys(customSessions || {})];
  const today = todayISO();
  const templates = useSessionTemplates();
  const recentMaxHold = recentBestHold(sessions, today, templates['Gentle Re-entry']?.recentMaxHoldDays || 14);

  const days: DayInfo[] = Array.from({ length: 7 }, (_, i) => {
    const d = dayjs().add(i, 'day');
    return { date: d.format('YYYY-MM-DD'), label: d.format('ddd D MMM'), isToday: i === 0 };
  });

  const sessionFor = (date: string): Session | undefined => sessions.find((s) => s.date === date);

  /** The phases a built-in session type will run today, as the timer builds them. */
  const phasesOf = (type: string): Phase[] => {
    if (customSessions[type]) return parseCustomSession(customSessions[type], currentMaxHold || 240);
    const template = templates[type];
    return template ? parseSessionPhases(type, template, currentMaxHold || 240, { recentMaxHold }) : [];
  };

  /** "About 33 min, 7 holds" for a built-in session type; '' for others. */
  const summaryOf = (type: string): string => {
    const phases = phasesOf(type);
    if (!phases.length) return '';
    const minutes = Math.round(phases.reduce((t, p) => t + Math.max(p.duration, 0), 0) / 60);
    const holds = phases.filter(isHoldPhase).length;
    const parts = [`About ${minutes} min`];
    if (holds) parts.push(`${holds} hold${holds === 1 ? '' : 's'}`);
    return parts.join(', ');
  };

  const changeType = (date: string, newType: string) => {
    const existing = sessionFor(date);
    onSessionUpdate(date, {
      notes: '',
      actualMaxHold: null,
      completed: false,
      ...existing,
      focus: newType,
      sessionType: newType,
      date
    } as Session);
  };

  const showExerciseInstructions = (exerciseType: string) => {
    setCurrentInstruction(exerciseInstructions[exerciseType]);
    setShowInstructions(true);
  };

  const todayDay = days[0];
  const todaySession = sessionFor(todayDay.date);
  const upcoming = days.slice(1);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
        <Calendar className="w-6 h-6" />
        Next 7 day training plan
      </h2>

      {/* Today */}
      <section
        aria-label="Today"
        className="relative rounded-xl border bg-white dark:bg-deep-800 border-gray-200 dark:border-deep-700 shadow-sm p-5 sm:p-6 pl-6 sm:pl-7"
      >
        <span aria-hidden className={`absolute -inset-y-px -left-px w-1.5 rounded-l-xl ${todaySession ? accentOf(todaySession.focus).bar : DEFAULT_ACCENT.bar}`} />
        <div className="text-xs font-semibold tracking-wider uppercase text-ocean-600 dark:text-ocean-400 mb-3">
          Today · {todayDay.label}
        </div>
        {todaySession ? (
          <div className="flex flex-col md:flex-row md:items-center gap-5">
            <div className="flex items-start gap-4 flex-1 min-w-0">
              {(() => {
                const Icon = ICONS[todaySession.focus] || Clock;
                return (
                  <div className={`shrink-0 w-14 h-14 rounded-xl flex items-center justify-center ${accentOf(todaySession.focus).icon}`}>
                    <Icon className="w-7 h-7" />
                  </div>
                );
              })()}
              <div className="min-w-0">
                <TypePicker date={todayDay.date} type={todaySession.focus} sessionTypes={sessionTypes} onPick={changeType} phases={phasesOf(todaySession.focus)} large />
                <div className="mt-1 text-sm text-gray-500 dark:text-deep-300">
                  <span className={accentOf(todaySession.focus).text}>{categoryOf(todaySession.focus) || 'Custom session'}</span>
                  {summaryOf(todaySession.focus) && <> · <RoutineToggle summary={summaryOf(todaySession.focus)} phases={phasesOf(todaySession.focus)} /></>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => navigate('/timer')} className="btn-primary flex items-center gap-2 px-5 py-2.5">
                <Play className="w-4 h-4" />
                {todaySession.completed ? 'Train again' : 'Start session'}
              </button>
              <button onClick={() => setShowSessionDetails(todaySession)} className="btn-secondary px-4 py-2.5">
                Details
              </button>
              <button
                onClick={() => onToggleComplete(todayDay.date)}
                aria-pressed={todaySession.completed}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  todaySession.completed
                    ? 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300'
                    : 'text-gray-500 dark:text-deep-300 hover:bg-gray-100 dark:hover:bg-deep-700'
                }`}
              >
                <Check className="w-4 h-4" />
                {todaySession.completed ? 'Completed' : 'Mark complete'}
              </button>
            </div>
          </div>
        ) : (
          <EmptyDay date={todayDay.date} sessionTypes={sessionTypes} onPick={changeType} />
        )}
      </section>

      {/* The next six days */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {upcoming.map((day) => {
          const session = sessionFor(day.date);
          const accent = session ? accentOf(session.focus) : DEFAULT_ACCENT;
          const Icon = session ? ICONS[session.focus] || Clock : Clock;
          return (
            <section
              key={day.date}
              aria-label={day.label}
              className="relative rounded-xl border bg-white dark:bg-deep-800 border-gray-200 dark:border-deep-700 p-4 pl-5 flex flex-col gap-3"
            >
              <span aria-hidden className={`absolute -inset-y-px -left-px w-1 rounded-l-xl ${accent.bar}`} />
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-gray-500 dark:text-deep-400">{day.label}</div>
                {session && <CompleteToggle completed={session.completed} onToggle={() => onToggleComplete(day.date)} />}
              </div>
              {session ? (
                <>
                  <div className="flex items-start gap-3">
                    <div className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${accent.icon}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <TypePicker date={day.date} type={session.focus} sessionTypes={sessionTypes} onPick={changeType} phases={phasesOf(session.focus)} done={session.completed} />
                      <div className="mt-0.5 text-xs text-gray-500 dark:text-deep-400">
                        <span className={accent.text}>{categoryOf(session.focus) || 'Custom session'}</span>
                        {summaryOf(session.focus) && <> · <RoutineToggle summary={summaryOf(session.focus)} phases={phasesOf(session.focus)} /></>}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowSessionDetails(session)}
                    className="self-start mt-auto flex items-center gap-1 text-sm font-medium text-ocean-600 dark:text-ocean-400 hover:text-ocean-700 dark:hover:text-ocean-300"
                  >
                    Details
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <EmptyDay date={day.date} sessionTypes={sessionTypes} onPick={changeType} />
              )}
            </section>
          );
        })}
      </div>

      {/* Training data */}
      {(onExportData || onImportData) && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 text-sm text-gray-500 dark:text-deep-400">
          <span className="mr-1">Your training data</span>
          {onExportData && (
            <button onClick={onExportData} className="btn-secondary flex items-center gap-2 text-sm">
              <Download className="w-4 h-4" />
              Export
            </button>
          )}
          {onImportData && (
            <label className="btn-secondary flex items-center gap-2 text-sm cursor-pointer">
              <Upload className="w-4 h-4" />
              Import
              <input type="file" accept=".json" onChange={onImportData} className="hidden" />
            </label>
          )}
        </div>
      )}

      {/* Modals */}
      <CustomSessionTypeModal
        isOpen={showCustomSessionModal}
        onClose={() => setShowCustomSessionModal(false)}
        onSave={(sessionData) => {
          onAddCustomSession(sessionData);
          setShowCustomSessionModal(false);
        }}
        currentMaxHold={currentMaxHold}
      />

      <SessionDetailsModal
        session={showSessionDetails}
        onClose={() => setShowSessionDetails(null)}
        currentMaxHold={currentMaxHold}
        onShowInstructions={showExerciseInstructions}
      />

      <ExerciseInstructionsModal
        isOpen={showInstructions}
        instruction={currentInstruction}
        onClose={() => setShowInstructions(false)}
      />
    </div>
  );
};

/** The session's length and holds; a tap or click shows the whole routine (for phones, which can't hover). */
const RoutineToggle: React.FC<{ summary: string; phases: Phase[] }> = ({ summary, phases }) => {
  const [open, setOpen] = useState<boolean>(false);
  const ref = React.useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="underline decoration-dotted underline-offset-2 hover:text-ocean-600 dark:hover:text-ocean-400"
      >
        {summary}
      </button>
      {open && phases.length > 0 && <RoutinePopup phases={phases} above={false} open />}
    </span>
  );
};

/** The whole routine of a session, phase by phase, shown while the pointer is on its name. */
const RoutinePopup: React.FC<{ phases: Phase[]; above: boolean; open?: boolean }> = ({ phases, above, open }) => {
  const total = phases.reduce((t, p) => t + Math.max(p.duration, 0), 0);
  const openEnded = phases.some((p) => p.duration <= 0 && p.type === 'max_hold');
  return (
    <div
      role="tooltip"
      className={`pointer-events-none ${open ? 'visible opacity-100' : 'invisible opacity-0 group-hover:visible group-hover:opacity-100 delay-150'} transition-opacity absolute z-30 left-0 ${above ? 'bottom-full mb-2' : 'top-full mt-2'} w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-gray-200 dark:border-deep-600 bg-white dark:bg-deep-900 shadow-xl p-3 text-xs`}
    >
      <ol className="space-y-0.5">
        {phases.map((p, i) => {
          const hold = isHoldPhase(p);
          const length =
            p.type === 'stretch_confirmation' ? 'when ready' : p.duration > 0 ? formatTime(p.duration) : 'until you stop';
          return (
            <li key={i} className="flex justify-between gap-3 tabular-nums">
              <span className={hold ? 'font-medium text-ocean-700 dark:text-ocean-300' : 'text-gray-600 dark:text-deep-300'}>
                {/^\d+% of max/.test(holdLabel(p.description)) ? `Hold at ${holdLabel(p.description)}` : holdLabel(p.description)}
              </span>
              <span className={hold ? 'text-ocean-700 dark:text-ocean-300' : 'text-gray-400 dark:text-deep-400'}>{length}</span>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 pt-2 border-t border-gray-200 dark:border-deep-700 flex justify-between font-medium text-gray-900 dark:text-white">
        <span>Total</span>
        <span className="tabular-nums">{formatTime(total)}{openEnded ? ' + max hold' : ''}</span>
      </div>
    </div>
  );
};

/** The session name, with a native picker laid over it to change the day's session. */
const TypePicker: React.FC<{
  date: string;
  type: string;
  sessionTypes: string[];
  onPick: (date: string, type: string) => void;
  phases: Phase[];
  large?: boolean;
  done?: boolean;
}> = ({ date, type, sessionTypes, onPick, phases, large, done }) => {
  // Open the routine upwards when it would run off the bottom of the window.
  const [above, setAbove] = useState<boolean>(false);
  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const height = phases.length * 18 + 60;
    setAbove(window.innerHeight - rect.bottom < height && rect.top > window.innerHeight - rect.bottom);
  };
  return (
  <div className="relative min-w-0 group" onMouseEnter={place}>
    <div
      className={`flex items-center gap-1 font-semibold ${large ? 'text-2xl' : 'text-base'} ${
        done ? 'text-gray-500 dark:text-deep-400' : 'text-gray-900 dark:text-white'
      }`}
    >
      <span className="leading-tight">{type}</span>
      <ChevronDown className={`shrink-0 text-gray-400 dark:text-deep-500 group-hover:text-ocean-500 ${large ? 'w-5 h-5' : 'w-4 h-4'}`} />
    </div>
    <select
      value={type}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onPick(date, e.target.value)}
      aria-label="Change this day's session"
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
    >
      {!sessionTypes.includes(type) && <option value={type}>{type}</option>}
      {sessionTypes.map((t) => (
        <option key={t} value={t}>{t}</option>
      ))}
    </select>
    {phases.length > 0 && <RoutinePopup phases={phases} above={above} />}
  </div>
  );
};

const CompleteToggle: React.FC<{ completed: boolean; onToggle: () => void }> = ({ completed, onToggle }) => (
  <button
    onClick={onToggle}
    aria-pressed={completed}
    aria-label={completed ? 'Completed: mark as not done' : 'Mark complete'}
    title={completed ? 'Completed' : 'Mark complete'}
    className={`shrink-0 w-8 h-8 rounded-full border-2 flex items-center justify-center transition-colors ${
      completed
        ? 'bg-green-500 border-green-500 text-white'
        : 'border-gray-300 dark:border-deep-600 text-transparent hover:border-green-500 hover:text-green-500'
    }`}
  >
    <Check className="w-4 h-4" strokeWidth={3} />
  </button>
);

/** A day with nothing planned: a picker to add a session. */
const EmptyDay: React.FC<{ date: string; sessionTypes: string[]; onPick: (date: string, type: string) => void }> = ({
  date,
  sessionTypes,
  onPick
}) => (
  <label className="flex items-center justify-between gap-3 text-sm text-gray-500 dark:text-deep-400">
    Rest day
    <select
      value=""
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => e.target.value && onPick(date, e.target.value)}
      className="input-field text-sm py-1.5 w-auto"
      aria-label="Add a session to this day"
    >
      <option value="">Add a session…</option>
      {sessionTypes.map((t) => (
        <option key={t} value={t}>{t}</option>
      ))}
    </select>
  </label>
);

export default WeekPlan;

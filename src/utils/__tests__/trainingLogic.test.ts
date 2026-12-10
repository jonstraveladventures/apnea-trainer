import {
  formatTime,
  parseTime,
  getWeekday,
  calculateProgress,
  generateSchedule,
  getLatestMaxHold,
  applyWeeklySchedule,
  recentBestHold,
  currentStreak,
  weekStart,
} from '../trainingLogic';
import { Session } from '../../types/index';

describe('formatTime', () => {
  it('formats 0 seconds as 00:00', () => {
    expect(formatTime(0)).toBe('00:00');
  });

  it('formats 65 seconds as 01:05', () => {
    expect(formatTime(65)).toBe('01:05');
  });

  it('formats 3600 seconds as 60:00', () => {
    expect(formatTime(3600)).toBe('60:00');
  });

  it('returns 00:00 for null', () => {
    expect(formatTime(null)).toBe('00:00');
  });

  it('returns 00:00 for undefined', () => {
    expect(formatTime(undefined)).toBe('00:00');
  });

  it('returns 00:00 for negative values', () => {
    expect(formatTime(-10)).toBe('00:00');
  });
});

describe('parseTime', () => {
  it('parses "01:30" to 90 seconds', () => {
    expect(parseTime('01:30')).toBe(90);
  });

  it('parses "00:45" to 45 seconds', () => {
    expect(parseTime('00:45')).toBe(45);
  });

  it('returns 0 for null', () => {
    expect(parseTime(null)).toBe(0);
  });

  it('returns 0 for undefined', () => {
    expect(parseTime(undefined)).toBe(0);
  });

  it('parses "5" as 5 minutes (300 seconds)', () => {
    // "5".split(":") => ["5"], mins=5, secs=undefined => (5*60)+(0) = 300
    expect(parseTime('5')).toBe(300);
  });
});

describe('getWeekday', () => {
  it('returns 1 for a known Monday', () => {
    // 2025-08-04 is a Monday
    expect(getWeekday('2025-08-04')).toBe(1);
  });

  it('returns 7 for a known Sunday', () => {
    // 2025-08-03 is a Sunday
    expect(getWeekday('2025-08-03')).toBe(7);
  });

  it('returns 3 for a known Wednesday', () => {
    // 2025-08-06 is a Wednesday
    expect(getWeekday('2025-08-06')).toBe(3);
  });
});

describe('calculateProgress', () => {
  it('returns 0 for an empty array', () => {
    expect(calculateProgress([])).toBe(0);
  });

  it('returns 60 when 3 of 5 sessions are completed', () => {
    const sessions: Session[] = [
      { date: '2025-08-02', focus: 'A', notes: '', actualMaxHold: null, completed: true },
      { date: '2025-08-03', focus: 'B', notes: '', actualMaxHold: null, completed: true },
      { date: '2025-08-04', focus: 'C', notes: '', actualMaxHold: null, completed: true },
      { date: '2025-08-05', focus: 'D', notes: '', actualMaxHold: null, completed: false },
      { date: '2025-08-06', focus: 'E', notes: '', actualMaxHold: null, completed: false },
    ];
    expect(calculateProgress(sessions)).toBe(60);
  });

  it('returns 100 when all sessions are completed', () => {
    const sessions: Session[] = [
      { date: '2025-08-02', focus: 'A', notes: '', actualMaxHold: null, completed: true },
      { date: '2025-08-03', focus: 'B', notes: '', actualMaxHold: null, completed: true },
    ];
    expect(calculateProgress(sessions)).toBe(100);
  });
});

describe('generateSchedule', () => {
  it('generates the correct number of days', () => {
    // 3-day range: Aug 2, 3, 4
    const schedule = generateSchedule('2025-08-02', '2025-08-04', 240);
    expect(schedule).toHaveLength(3);
  });

  it('each session has date, focus, and completed=false', () => {
    const schedule = generateSchedule('2025-08-02', '2025-08-04', 240);
    schedule.forEach((session) => {
      expect(session.date).toBeDefined();
      expect(session.focus).toBeDefined();
      expect(session.completed).toBe(false);
    });
  });

  it('returns an empty array if start > end', () => {
    const schedule = generateSchedule('2025-08-10', '2025-08-05', 240);
    expect(schedule).toHaveLength(0);
  });

  it('generates a single-day schedule when start equals end', () => {
    const schedule = generateSchedule('2025-08-02', '2025-08-02', 240);
    expect(schedule).toHaveLength(1);
  });
});

describe('getLatestMaxHold', () => {
  it('returns the most recent non-null max hold', () => {
    const sessions: Session[] = [
      { date: '2025-08-02', focus: 'A', notes: '', actualMaxHold: 120, completed: true },
      { date: '2025-08-05', focus: 'B', notes: '', actualMaxHold: 180, completed: true },
      { date: '2025-08-03', focus: 'C', notes: '', actualMaxHold: 150, completed: true },
    ];
    // Most recent by date is Aug 5 with 180
    expect(getLatestMaxHold(sessions)).toBe(180);
  });

  it('returns null if no max holds exist', () => {
    const sessions: Session[] = [
      { date: '2025-08-02', focus: 'A', notes: '', actualMaxHold: null, completed: false },
      { date: '2025-08-03', focus: 'B', notes: '', actualMaxHold: null, completed: false },
    ];
    expect(getLatestMaxHold(sessions)).toBeNull();
  });

  it('returns null for an empty array', () => {
    expect(getLatestMaxHold([])).toBeNull();
  });

  it('skips sessions with actualMaxHold of 0', () => {
    const sessions: Session[] = [
      { date: '2025-08-02', focus: 'A', notes: '', actualMaxHold: 0, completed: true },
      { date: '2025-08-03', focus: 'B', notes: '', actualMaxHold: 200, completed: true },
    ];
    expect(getLatestMaxHold(sessions)).toBe(200);
  });
});

describe('applyWeeklySchedule', () => {
  // 2026-11-12 is a Thursday.
  const today = '2026-11-12';
  const weekly = {
    monday: 'Maximal Breath-Hold Training',
    tuesday: 'Breath Control',
    wednesday: 'O₂ Tolerance',
    thursday: 'Recovery & Flexibility',
    friday: 'Max Breath-Hold',
    saturday: 'Recovery & Flexibility',
    sunday: 'Traditional CO₂ Tables'
  };
  const session = (date: string, extra: Partial<Session> = {}): Session => ({
    date, focus: 'Breath Control', sessionType: 'Breath Control', notes: '', actualMaxHold: null, completed: false, ...extra
  });

  it('keeps past sessions exactly, re-plans uncompleted days from today and adds missing days', () => {
    const past = session('2026-11-10', { completed: true, sessionTime: 900, actualMaxHold: 200, notes: 'good' });
    const pastMissed = session('2026-11-11');
    const result = applyWeeklySchedule([past, pastMissed, session('2026-11-12'), session('2026-11-13')], weekly, 240, today, '2026-11-15');

    expect(result.map((s) => s.date)).toEqual(['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']);
    expect(result[0]).toEqual(past);
    expect(result[1]).toEqual(pastMissed);
    expect(result.slice(2).map((s) => s.focus)).toEqual([
      'Recovery & Flexibility', 'Max Breath-Hold', 'Recovery & Flexibility', 'Traditional CO₂ Tables'
    ]);
  });

  it('never changes a completed, timed or noted session, or today with a recorded max hold', () => {
    const kept = [
      session('2026-11-12', { actualMaxHold: 210 }),
      session('2026-11-13', { completed: true }),
      session('2026-11-14', { notes: 'swap to Sunday' }),
      session('2026-11-15', { sessionTime: 120 })
    ];
    const result = applyWeeklySchedule(kept, weekly, 240, today, '2026-11-15');
    expect(result).toEqual(kept);
  });

  it('clears a max hold stamped on a future day that was never done', () => {
    const result = applyWeeklySchedule([session('2026-11-13', { actualMaxHold: 240 })], weekly, 240, today, '2026-11-13');
    expect(result[0].actualMaxHold).toBeNull();
  });

  it('without reassignTypes keeps the type of a day changed by hand', () => {
    const result = applyWeeklySchedule([session('2026-11-13', { focus: 'Breath Control' })], weekly, 240, today, '2026-11-14', { reassignTypes: false });
    const byDate = Object.fromEntries(result.map((s) => [s.date, s.focus]));
    expect(byDate['2026-11-13']).toBe('Breath Control');
    expect(byDate['2026-11-14']).toBe('Recovery & Flexibility');
  });
});

describe('generateSchedule with a weekly schedule', () => {
  it('uses the weekly schedule for each weekday', () => {
    const schedule = generateSchedule('2026-11-09', '2026-11-15', 240, { monday: 'Breath Control', friday: 'CO₂ Tolerance' });
    expect(schedule[0].focus).toBe('Breath Control');
    expect(schedule[4].focus).toBe('CO₂ Tolerance');
    schedule.forEach((s) => expect(s.actualMaxHold).toBeNull());
  });
});

describe('recentBestHold', () => {
  const s = (date: string, actualMaxHold: number | null) => ({ date, actualMaxHold });

  it('takes the longest max hold of the last 14 days, today included', () => {
    const sessions = [s('2026-11-26', 300), s('2026-11-27', 200), s('2026-12-05', 230), s('2026-12-10', null)];
    expect(recentBestHold(sessions, '2026-12-10', 14)).toBe(230);
    expect(recentBestHold(sessions, '2026-12-10', 15)).toBe(300);
    expect(recentBestHold(sessions, '2026-12-11', 15)).toBe(230);
    expect(recentBestHold(sessions, '2026-12-09', 14)).toBe(300);
    expect(recentBestHold([...sessions, s('2026-12-10', 250)], '2026-12-10', 14)).toBe(250);
  });

  it('ignores holds older than the window and planned future days', () => {
    expect(recentBestHold([s('2026-11-26', 300)], '2026-12-10', 14)).toBeNull();
    expect(recentBestHold([s('2026-11-27', 200)], '2026-12-10', 14)).toBe(200);
    expect(recentBestHold([s('2026-12-12', 200)], '2026-12-10', 14)).toBeNull();
  });
});

describe('currentStreak', () => {
  it('counts days in a row ending today', () => {
    expect(currentStreak(['2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-11')).toBe(3);
  });
  it('ends yesterday when today is not trained yet', () => {
    expect(currentStreak(['2026-12-09', '2026-12-10'], '2026-12-11')).toBe(2);
  });
  it('stops at a missed day', () => {
    expect(currentStreak(['2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-11')).toBe(3);
    expect(currentStreak(['2026-12-08'], '2026-12-11')).toBe(0);
  });
  it('runs across a month end', () => {
    expect(currentStreak(['2026-11-30', '2026-12-01'], '2026-12-01')).toBe(2);
  });
});

describe('weekStart', () => {
  it('gives the Monday of the week, with Sunday ending the week', () => {
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // Monday
    expect(weekStart('2026-12-10')).toBe('2026-12-07'); // Thursday
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // Sunday
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // next Monday
    expect(weekStart('2026-03-01')).toBe('2026-02-23'); // Sunday after a month end
  });
});

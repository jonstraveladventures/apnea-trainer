import React, { useState } from 'react';
import dayjs from 'dayjs';
import { Check, History, Pencil } from 'lucide-react';
import { Session } from '../../types';
import { formatTime, todayISO } from '../../utils/trainingLogic';
import { holdLabel } from '../../utils/phaseUtils';

interface SessionHistoryProps {
  sessions: Session[];
  /** Save a corrected max hold or a note for the session on `date`. */
  onEdit: (date: string, changes: Pick<Session, 'notes' | 'actualMaxHold'>) => void;
}

const PAGE = 15;

/** "2:15", "135" or "2m15" → seconds; '' → null; anything else → undefined (invalid). */
export function parseHoldInput(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  const mmss = /^(\d{1,2})[:m.](\d{1,2})s?$/.exec(t);
  if (mmss && +mmss[2] < 60) return +mmss[1] * 60 + +mmss[2];
  if (/^\d{1,4}$/.test(t)) return +t;
  return undefined;
}

/** Past sessions, newest first, with their max hold, first contractions and notes, each editable. */
const SessionHistory: React.FC<SessionHistoryProps> = ({ sessions, onEdit }) => {
  const today = todayISO();
  const past = sessions
    .filter((s) => s.date <= today && (s.completed || s.notes || s.actualMaxHold))
    .sort((a, b) => b.date.localeCompare(a.date));
  const [shown, setShown] = useState<number>(PAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const [hold, setHold] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const startEdit = (s: Session) => {
    setEditing(s.date);
    setHold(s.actualMaxHold ? formatTime(s.actualMaxHold) : '');
    setNotes(s.notes || '');
  };
  const parsedHold = parseHoldInput(hold);
  const save = (date: string) => {
    if (parsedHold === undefined) return;
    onEdit(date, { notes: notes.trim(), actualMaxHold: parsedHold });
    setEditing(null);
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2 mb-4">
        <History className="w-4 h-4 text-deep-400" />
        <h3 className="font-semibold text-gray-900 dark:text-white">Session history</h3>
      </div>

      {past.length === 0 ? (
        <div className="text-sm text-gray-400 dark:text-deep-500">Completed sessions will appear here.</div>
      ) : (
        <ul className="divide-y divide-gray-200 dark:divide-deep-700 rounded-lg border border-gray-200 dark:border-deep-700">
          {past.slice(0, shown).map((s) => (
            <li key={s.date} className="p-3 sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-900 dark:text-white">
                    {s.focus}
                    {s.completed && <Check className="inline w-4 h-4 ml-1.5 -mt-0.5 text-green-500" aria-label="completed" />}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-deep-400">
                    {dayjs(s.date).format('ddd D MMM YYYY')}
                    {s.sessionTime ? ` · ${formatTime(s.sessionTime)}` : ''}
                    {s.actualMaxHold ? ` · max hold ${formatTime(s.actualMaxHold)}` : ''}
                  </div>
                </div>
                {editing !== s.date && (
                  <button
                    onClick={() => startEdit(s)}
                    className="shrink-0 flex items-center gap-1 text-xs text-ocean-600 dark:text-ocean-400 hover:underline"
                    aria-label={`Edit ${s.focus} on ${dayjs(s.date).format('D MMM')}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                )}
              </div>

              {editing === s.date ? (
                <div className="mt-3 space-y-3">
                  <label className="block text-xs text-gray-500 dark:text-deep-300">
                    Max hold (m:ss, empty for none)
                    <input
                      value={hold}
                      onChange={(e) => setHold(e.target.value)}
                      inputMode="numeric"
                      placeholder="e.g. 3:45"
                      className="input-field mt-1 w-32 block"
                    />
                    {parsedHold === undefined && <span className="text-red-500">Enter a time such as 3:45</span>}
                  </label>
                  <label className="block text-xs text-gray-500 dark:text-deep-300">
                    Notes
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      placeholder="How did it feel? Contractions, sleep, anything unusual"
                      className="input-field mt-1 w-full block"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button onClick={() => save(s.date)} disabled={parsedHold === undefined} className="btn-primary text-sm px-4 py-1.5 disabled:opacity-50">
                      Save
                    </button>
                    <button onClick={() => setEditing(null)} className="btn-secondary text-sm px-4 py-1.5">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {s.contractions && s.contractions.length > 0 && (
                    <div className="mt-1 text-xs text-gray-500 dark:text-deep-400">
                      First contractions: {s.contractions.map((c) => `${holdLabel(c.description)} at ${formatTime(c.at)}`).join(', ')}
                    </div>
                  )}
                  {s.notes && <p className="mt-1.5 text-sm text-gray-700 dark:text-deep-200 whitespace-pre-line">{s.notes}</p>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {past.length > shown && (
        <button onClick={() => setShown(shown + PAGE)} className="mt-3 text-sm text-ocean-600 dark:text-ocean-400 hover:underline">
          Show older sessions
        </button>
      )}
    </div>
  );
};

export default SessionHistory;

import React, { useState } from 'react';
import { formatTime, todayISO } from '../utils/trainingLogic';
import { useAppContext } from '../context/AppContext';
import { holdLabel } from '../utils/phaseUtils';
import { SessionSummary as SessionSummaryType } from '../types';

interface SessionSummaryProps {
  sessionCompleted: boolean;
  sessionSummary: SessionSummaryType | null;
  onResetTimer: () => void;
  onResetSessionCompletion: () => void;
}

const SessionSummary: React.FC<SessionSummaryProps> = ({
  sessionCompleted,
  sessionSummary,
  onResetTimer,
  onResetSessionCompletion
}) => {
  const { state, actions } = useAppContext();
  const todaySession = state.sessions.find((s) => s.date === todayISO());
  const [note, setNote] = useState<string>('');
  const [saved, setSaved] = useState<boolean>(false);

  if (!sessionCompleted || !sessionSummary) {
    return null;
  }

  const saveNote = () => {
    if (!todaySession || !note.trim()) return;
    const notes = todaySession.notes ? `${todaySession.notes}\n${note.trim()}` : note.trim();
    actions.updateSession(todaySession.date, { notes });
    setNote('');
    setSaved(true);
  };

  return (
    <div className="mb-6 p-4 bg-green-900/20 border border-green-700 rounded-lg">
      <div className="text-center">
        <div className="text-2xl mb-2">🎉</div>
        <div className="text-lg font-semibold text-green-400 mb-2">
          Session Complete!
        </div>
        <div className="space-y-1 text-sm text-gray-500 dark:text-deep-300">
          <div>Focus: {sessionSummary?.focus || 'Unknown'}</div>
          <div>Total Time: {formatTime(sessionSummary?.totalTime || 0)}</div>
          <div>Phases Completed: {sessionSummary?.completedPhases || 0}/{sessionSummary?.totalPhases || 0}</div>
          {sessionSummary.bestHold ? (
            <div className="text-base font-semibold text-gray-900 dark:text-white pt-1">
              Best hold: {formatTime(sessionSummary.bestHold)}
            </div>
          ) : null}
          {sessionSummary.contractions && sessionSummary.contractions.length > 0 ? (
            <div className="pt-2">
              <div className="font-semibold text-gray-900 dark:text-white">First contractions</div>
              {sessionSummary.contractions.map((c) => (
                <div key={c.phase}>
                  {holdLabel(c.description)}: {formatTime(c.at)}
                  {c.planned > 0 ? ` of ${formatTime(c.planned)}` : ''}
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {todaySession && (
          <div className="mt-4 max-w-md mx-auto text-left">
            <label className="block text-xs text-gray-500 dark:text-deep-300">
              Add a note to today's session
              <textarea
                value={note}
                onChange={(e) => { setNote(e.target.value); setSaved(false); }}
                rows={2}
                placeholder="How did it feel? Contractions, sleep, anything unusual"
                className="input-field mt-1 w-full block"
              />
            </label>
            <div className="mt-2 flex items-center gap-3">
              <button onClick={saveNote} disabled={!note.trim()} className="btn-secondary text-xs disabled:opacity-50">
                Save note
              </button>
              {saved && <span className="text-xs text-green-500">Saved. You can edit it under Progress.</span>}
            </div>
          </div>
        )}
        <div className="flex gap-2 justify-center mt-3">
          <button
            onClick={onResetTimer}
            className="btn-secondary text-xs"
          >
            Reset Timer
          </button>
          <button
            onClick={onResetSessionCompletion}
            className="btn-secondary text-xs"
          >
            Remove Completion
          </button>
        </div>
      </div>
    </div>
  );
};

export default SessionSummary;

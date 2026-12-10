import React from 'react';
import { Session } from '../../types';
import { currentStreak } from '../../utils/trainingLogic';

interface StreakCounterProps {
  sessions: Session[];
}

const StreakCounter: React.FC<StreakCounterProps> = ({ sessions }) => {
  const streak = currentStreak(sessions.filter((s) => s.completed).map((s) => s.date));

  return (
    <div className="text-center">
      <div className="text-3xl font-bold text-orange-400 mb-2">
        {streak} <span className="text-2xl" role="img" aria-label="fire">🔥</span>
      </div>
      <div className="text-sm text-gray-400 dark:text-deep-400 mb-1">Day Streak</div>
      <div className="text-xs text-gray-400 dark:text-deep-500">
        {streak === 0 ? 'Complete today\'s session!' : `${streak} consecutive day${streak !== 1 ? 's' : ''}`}
      </div>
    </div>
  );
};

export default StreakCounter;

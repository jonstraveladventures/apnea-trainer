import { useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import { SESSION_TEMPLATES } from '../config/sessionTemplates';
import { SessionTemplate, SessionTemplates } from '../types';

/** The built-in templates with a profile's own edits laid over them. */
export function mergeTemplates(overrides?: Record<string, SessionTemplate> | null): SessionTemplates {
  if (!overrides) return SESSION_TEMPLATES;
  const merged: SessionTemplates = { ...SESSION_TEMPLATES };
  for (const [type, edited] of Object.entries(overrides)) {
    if (SESSION_TEMPLATES[type] && edited) merged[type] = { ...SESSION_TEMPLATES[type], ...edited };
  }
  return merged;
}

/** The session templates of the current profile, including the edits saved to it. */
export default function useSessionTemplates(): SessionTemplates {
  const { state } = useAppContext();
  const overrides = state.profiles[state.currentProfile]?.sessionTemplates;
  return useMemo(() => mergeTemplates(overrides), [overrides]);
}

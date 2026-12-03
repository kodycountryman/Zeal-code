// SHARED UI: a question with a few answers. The system alert on iOS; the glass pop-up elsewhere
// (Android alerts stop at three buttons and web ignores them).
import React, { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import PopupCard, { type PopupAction } from '@/components/ui/PopupCard';
import { askChoice } from '@/services/confirm';

export interface Choice {
  title: string;
  message?: string;
  actions: PopupAction[];
}

export default function ChoicePrompt({ choice, onCancel }: { choice: Choice | null; onCancel: () => void }) {
  const latest = useRef({ choice, onCancel });
  latest.current = { choice, onCancel };
  const key = choice ? `${choice.title}\n${choice.message ?? ''}` : null;

  useEffect(() => {
    const { choice: shown, onCancel: cancel } = latest.current;
    if (Platform.OS !== 'ios' || !shown) return;
    askChoice(shown.title, shown.message, shown.actions, cancel);
  }, [key]);

  if (Platform.OS === 'ios' || !choice) return null;
  return (
    <PopupCard
      visible
      onClose={onCancel}
      title={choice.title}
      message={choice.message}
      actions={choice.actions}
      link={{ label: 'Cancel', onPress: onCancel }}
    />
  );
}

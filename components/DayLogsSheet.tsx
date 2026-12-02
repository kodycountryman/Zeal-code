import React from 'react';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import type { DayPrescription } from '@/services/planEngine';

export interface DayEvent {
  type: 'workout' | 'run';
  id: string;
  name: string;
  subtitle: string;
  kind?: 'completed' | 'planned';
  planDay?: DayPrescription;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  dateStr: string;
  events: DayEvent[];
  onSelectEvent: (event: DayEvent) => void;
}

function formatDateTitle(dateStr: string): string {
  if (!dateStr) return '';
  // dateStr is YYYY-MM-DD. Parse as local date by appending T00:00:00.
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function DayLogsSheet({ visible, onClose, dateStr, events, onSelectEvent }: Props) {
  return (
    <Drawer visible={visible} onClose={onClose} title={formatDateTitle(dateStr)}>
      <GroupedSection>
        {events.map((event) => (
          <ListRow
            key={event.id}
            label={event.name}
            subtitle={event.subtitle}
            icon={event.type === 'workout' ? 'dumbbell' : 'figure-run'}
            chevron
            onPress={() => onSelectEvent(event)}
          />
        ))}
      </GroupedSection>
    </Drawer>
  );
}

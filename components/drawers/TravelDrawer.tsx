// "I'm traveling": when, what equipment, which days are out, and what that changes. Opened from the plan screens.
import React, { useEffect, useMemo, useState } from 'react';
import Drawer from '@/components/ui/Drawer';
import { DateRow, GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useTravel, type TripForm } from '@/hooks/useTravel';
import { gymSelection } from '@/services/equipment';
import { addDays, sessionName } from '@/services/planCoach';
import { MAX_TRIP_DAYS, TRIP_GEAR } from '@/services/planTrip';
import { showProGate } from '@/services/proGate';
import { haptic } from '@/theme/motion';

const toDate = (s: string) => new Date(`${s}T12:00:00`);
const toStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pretty = (s: string) => toDate(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const weekday = (s: string) => toDate(s).toLocaleDateString('en-US', { weekday: 'short' });

/** The next Sunday, or the one after when that is too soon to be a trip. */
const suggestedEnd = (today: string) => addDays(today, (7 - toDate(today).getDay()) % 7 || 7);

export default function TravelDrawer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { savedGyms } = useAppContext();
  const { today, current, preview, sessionsBetween, start, end } = useTravel();
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(suggestedEnd(today));
  const [gearId, setGearId] = useState(TRIP_GEAR[0].id);
  const [daysOff, setDaysOff] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Opens on the trip that is on, or on a fresh one.
  useEffect(() => {
    if (!visible) return;
    setFrom(current?.from ?? today);
    setUntil(current?.until ?? suggestedEnd(today));
    setGearId(current?.gearId ?? TRIP_GEAR[0].id);
    setDaysOff(current?.daysOff ?? []);
    setSaving(false);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const gear = useMemo(() => [
    ...TRIP_GEAR,
    // A gym nobody filled in would say "nothing there", which No equipment already covers.
    ...savedGyms.filter((g) => Object.values(g.equipment).some((n) => n > 0)).map((g) => ({ id: g.id, name: g.name, detail: 'Saved gym', equipment: gymSelection(g.equipment) })),
  ], [savedGyms]);
  const picked = gear.find((g) => g.id === gearId) ?? gear[0];
  const planned = useMemo(() => sessionsBetween(from, until), [sessionsBetween, from, until]);
  const byDay = useMemo(() => {
    const days = new Map<string, string[]>();
    for (const d of planned) days.set(d.date, [...(days.get(d.date) ?? []), sessionName(d)]);
    return [...days];
  }, [planned]);
  const form: TripForm = useMemo(() => ({
    from, until, gearId: picked.id, gearName: picked.name, equipment: picked.equipment, daysOff: daysOff.filter((d) => d >= from && d <= until),
  }), [from, until, picked, daysOff]);
  const change = useMemo(() => preview(form), [preview, form]);

  const save = async (run: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    await run();
    haptic.success();
    onClose();
  };
  const toggle = (date: string) => { haptic.select(); setDaysOff((all) => (all.includes(date) ? all.filter((d) => d !== date) : [...all, date])); };

  return (
    <Drawer visible={visible} onClose={onClose} title="Travel" stackBehavior="push" onDone={() => { void save(() => start(form)); }} doneDisabled={saving} doneTestID="travel-save">
      <GroupedSection footer="Your normal plan comes back by itself the day after.">
        <DateRow
          label="Away from" value={toDate(from)} minimumDate={toDate(from < today ? from : today)} testID="travel-from"
          onChange={(d) => { const s = toStr(d); setFrom(s); if (until < s) setUntil(s); else if (until > addDays(s, MAX_TRIP_DAYS)) setUntil(addDays(s, MAX_TRIP_DAYS)); }}
        />
        <DateRow label="Until" value={toDate(until)} minimumDate={toDate(from > today ? from : today)} maximumDate={toDate(addDays(from, MAX_TRIP_DAYS))} onChange={(d) => setUntil(toStr(d))} testID="travel-until" />
      </GroupedSection>

      <GroupedSection title="What you'll have">
        {gear.map((g) => <OptionRow key={g.id} label={g.name} detail={g.detail} selected={g.id === picked.id} onPress={() => { haptic.select(); setGearId(g.id); }} testID={`travel-gear-${g.id}`} />)}
      </GroupedSection>

      {byDay.length ? (
        <GroupedSection title="Days you can't train" footer="Tap travel days or days with no time. Those sessions move to a day that fits, or are skipped.">
          {byDay.map(([date, names]) => (
            <OptionRow key={date} label={pretty(date)} detail={names.join(' and ')} selected={daysOff.includes(date)} onPress={() => toggle(date)} testID={`travel-off-${date}`} />
          ))}
        </GroupedSection>
      ) : null}

      <GroupedSection title="What changes" footer="Nothing changes until you tap the checkmark.">
        {change.lifts.length ? (
          <ListRow label={`${change.lifts.length} ${change.lifts.length === 1 ? 'workout' : 'workouts'}`} subtitle="Same muscles, with exercises that fit" value={picked.name} />
        ) : null}
        {change.changes.map((c) => <ListRow key={`${c.from}${c.name}`} label={c.name} value={c.to ? `${weekday(c.from)} to ${weekday(c.to)}` : `${weekday(c.from)}, skipped`} />)}
        {change.runs ? <ListRow label={`${change.runs} ${change.runs === 1 ? 'run stays' : 'runs stay'} as planned`} /> : null}
        {!change.lifts.length && !change.changes.length && !change.runs ? <ListRow label="Nothing is planned on those days" /> : null}
      </GroupedSection>

      {current ? (
        <GroupedSection footer="Puts your normal gym back, and any moved session that is still ahead.">
          <ListRow label="End trip now" icon="home" onPress={() => { void save(end); }} testID="travel-end" />
        </GroupedSection>
      ) : null}
    </Drawer>
  );
}

/** The plan screens' Travel row. Pro only: free accounts go to the paywall. */
export function TravelRow() {
  const { hasPro, openPaywall } = useSubscription();
  const { today, current } = useTravel();
  const [open, setOpen] = useState(false);
  const value = !current ? undefined : current.from > today ? `From ${pretty(current.from)}` : `Until ${pretty(current.until)}`;
  return (
    <>
      <ListRow label="Travel" icon="plane" value={value} badge={hasPro ? undefined : 'PRO'} chevron onPress={() => { if (hasPro) setOpen(true); else showProGate('planBuilder', openPaywall); }} testID="plan-travel" />
      <TravelDrawer visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

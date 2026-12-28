// SHARED UI: grouped lists for drawers. Sizes live in theme/drawer.ts: edit there to change every drawer.
import React, { Children, Fragment, createContext, isValidElement, useContext, useEffect, useId, useRef, useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  ActionSheetIOS,
  findNodeHandle,
  Platform,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { IS_IOS_27 } from '@/constants/platform';
import { useZealTheme } from '@/context/AppContext';
import { toast } from '@/services/toast';
import { FONT, IOS_TEXT } from '@/theme/type';
import type { AppIconName } from '@/constants/iconMap';
import { drawer as drawerTheme, drawerNative, DEFAULT_PICKER_STYLE } from '@/theme/drawer';
import { useDrawerPickerHost } from '@/components/drawers/drawerPicker';
import SheetTextInput from '@/components/drawers/SheetTextInput';
import { useDrawerLook } from '@/components/drawers/drawerLook';
import ZealSwitch from '@/components/ZealSwitch';
import CustomSlider from '@/components/CustomSlider';
import { SEMANTIC, withAlpha } from '@/theme/color';
import { space } from '@/theme/shape';
import { MenuButton, isMenuButtonAvailable } from '@/modules/zeal-native-sheet/src';
import Pill from '@/components/ui/Pill';

// ─────────────────────────────────────────────────────────────────
// Grouped-list building blocks for drawers (the iOS "inset grouped" look).
//
//   <GroupedSection title="Details" footer="Optional hint">
//     <ListRow label="Activity" value="Strength" onPress={…} chevron />
//     <ExpandRow label="Date" value="Today" expanded={open} onToggle={…}>
//       <OptionRow label="Today" selected onPress={…} />
//     </ExpandRow>
//   </GroupedSection>
//
// Accent color is only used for selection (checkmarks), links and the primary
// action; everything else is neutral. See the "Drawer design language" notes.
//
// Inside a drawer (native look by default) these draw like Apple's own sheets (theme/drawer.ts
// drawerNative); everywhere else they keep the classic look.
// ─────────────────────────────────────────────────────────────────

/** Sizes and fills of the surrounding drawer's look. */
/** True inside a drawer that draws a near-black sheet (dark theme only), so its cards use a lighter fill. */
export const DeepSheetContext = createContext(false);

/** Lets a section's (i) show its tip inside the drawer (the app toast sits behind a native sheet). Set by `Drawer`. */
export const HintContext = createContext<((title: string, message: string) => void) | null>(null);

export function useListLook() {
  const native = useDrawerLook() === 'native';
  const deep = useContext(DeepSheetContext);
  const { colors, isDark, look: themeLook } = useZealTheme();
  // The active theme's drawer tones (a theme pack can repaint them; otherwise the iOS 27 values).
  const surface = themeLook.drawer;
  return {
    native,
    groupRadius: surface.groupRadius,
    group: native ? (deep && isDark && !surface.custom ? drawerNative.dark.deepGroup : surface.group) : colors.card,
    divider: native ? surface.divider : colors.border,
    pressed: native ? surface.pressed : `${colors.border}55`,
    // Footers and row details: the muted grey is too faint on the glass sheet.
    note: native ? colors.textSecondary : colors.textMuted,
    rowStyle: native ? styles.rowNative : null,
  };
}

const ROW_MIN_HEIGHT = drawerTheme.rowMinHeight;
const ROW_PADDING_H = drawerTheme.rowPaddingH;

interface GroupedSectionProps {
  /** Small uppercase label above the group. */
  title?: string;
  /** Explanatory text below the group. */
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Fill or border of the rounded group itself (seasonal looks). */
  groupStyle?: StyleProp<ViewStyle>;
  /** Small control at the right end of the title line, e.g. a List / Map toggle. */
  accessory?: React.ReactNode;
  /** Adds a small (i) after the title; tapping it shows this text in a toast. For headings that may not explain themselves. */
  hint?: string;
}

/** A rounded group of rows with hairline dividers between them. */
export function GroupedSection({ title, footer, children, style, groupStyle, accessory, hint }: GroupedSectionProps) {
  const showHint = useContext(HintContext);
  const { colors } = useZealTheme();
  const look = useListLook();
  const rows = Children.toArray(children);

  return (
    <View style={[styles.section, look.native && styles.sectionNative, style]}>
      {title ? (
        <View style={accessory || hint ? styles.titleRow : undefined}>
          <View style={styles.titleLeft}>
            <Text
              style={[
                styles.sectionTitle,
                look.native && styles.sectionTitleNative,
                { color: look.native ? colors.textSecondary : colors.textMuted },
                accessory || hint ? styles.titleInRow : undefined,
              ]}
              accessibilityRole="header"
            >
              {look.native ? title : title.toUpperCase()}
            </Text>
            {hint ? (
              <Pressable
                onPress={() => (showHint ? showHint(title, hint) : toast.info(title, hint))}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={`About ${title}`}
                style={styles.titleHint}
              >
                <PlatformIcon name="info" size={15} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          {accessory ? <View style={styles.titleAccessory}>{accessory}</View> : null}
        </View>
      ) : null}
      <View style={[styles.group, look.native && { borderRadius: look.groupRadius }, { backgroundColor: look.group }, groupStyle]}>
        {rows.map((row, i) => (
          <Fragment key={isValidElement(row) && row.key != null ? String(row.key) : i}>
            {i > 0 ? (
              <View style={[styles.divider, look.native && styles.dividerNative, { backgroundColor: look.divider }]} />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? (
        <Text style={[styles.sectionFooter, look.native && styles.sectionFooterNative, { color: look.note }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

interface ListRowProps {
  label: string;
  /** Right-aligned secondary text (the row's current value). */
  value?: string;
  /** Show a trailing chevron (a row that navigates or expands). */
  chevron?: boolean | 'down' | 'up';
  icon?: AppIconName;
  /** Smaller second line under the label. */
  subtitle?: string;
  /** Icon color. Default: the accent. */
  iconColor?: string;
  onPress?: () => void;
  /** Press and hold, e.g. to open an action menu. */
  onLongPress?: () => void;
  destructive?: boolean;
  /** Custom trailing content (replaces value/chevron). */
  trailing?: React.ReactNode;
  /** Small tinted label beside the title, e.g. "PR". */
  badge?: string;
  testID?: string;
  accessibilityLabel?: string;
}

/** A single row: label on the left, value / chevron on the right. */
export function ListRow({
  label,
  value,
  chevron,
  icon,
  subtitle,
  iconColor,
  onPress,
  onLongPress,
  destructive,
  trailing,
  badge,
  testID,
  accessibilityLabel,
}: ListRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  const chevronName: AppIconName =
    chevron === 'down' ? 'chevron-down' : chevron === 'up' ? 'chevron-up' : 'chevron-right';

  const content = (
    <View style={[styles.row, look.rowStyle]}>
      {icon ? <PlatformIcon name={icon} size={18} color={destructive ? SEMANTIC.danger : iconColor ?? accent} /> : null}
      <View style={[styles.labelWrap, icon ? { marginLeft: 12 } : null]}>
        <View style={styles.labelLine}>
          <Text style={[styles.rowLabel, { color: destructive ? SEMANTIC.danger : colors.text }]} numberOfLines={1}>
            {label}
          </Text>
          {badge ? <Pill text={badge} color={accent} /> : null}
        </View>
        {subtitle ? <Text style={[styles.optionDetail, { color: look.note }]}>{subtitle}</Text> : null}
      </View>
      <View style={styles.spacer} />
      {trailing ?? (
        <>
          {value ? (
            <Text style={[styles.rowValue, { color: colors.textSecondary }]} numberOfLines={1}>
              {value}
            </Text>
          ) : null}
          {chevron ? (
            <PlatformIcon name={chevronName} size={13} color={colors.textMuted} strokeWidth={2.6} style={{ marginLeft: 8 }} />
          ) : null}
        </>
      )}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [label, value, subtitle].filter(Boolean).join(', ')}
      testID={testID}
      style={({ pressed }) => (pressed ? { backgroundColor: look.pressed } : null)}
    >
      {content}
    </Pressable>
  );
}

interface ExpandRowProps {
  label: string;
  value?: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  testID?: string;
}

/** A row that opens its own content right underneath (disclosure). */
export function ExpandRow({ label, value, expanded, onToggle, children, testID }: ExpandRowProps) {
  const look = useListLook();
  return (
    <View>
      <ListRow
        label={label}
        value={value}
        chevron={expanded ? 'up' : 'down'}
        onPress={onToggle}
        testID={testID}
      />
      {expanded ? (
        <View style={[styles.expandBody, { borderTopColor: look.divider }]}>{children}</View>
      ) : null}
    </View>
  );
}

interface OptionRowProps {
  leading?: React.ReactNode;
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Smaller secondary text under the label. */
  detail?: string;
  testID?: string;
}

/** A choice row: checkmark on the right when selected. */
export function OptionRow({ leading, label, selected, onPress, detail, testID }: OptionRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
      style={({ pressed }) => [styles.optionRow, look.rowStyle, pressed && { backgroundColor: look.pressed }]}
    >
      {leading}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
        {detail ? <Text style={[styles.optionDetail, { color: look.note }]}>{detail}</Text> : null}
      </View>
      {selected ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} /> : null}
    </Pressable>
  );
}

interface CheckRowProps {
  label: string;
  checked: boolean;
  onPress: () => void;
  /** Smaller second line under the label. */
  detail?: string;
  /** Adds an (i) at the end of the row for the finer choices. */
  onInfo?: () => void;
  testID?: string;
}

/** A tick-list row, like the Wi-Fi list: the checkmark in front, an optional (i) behind. */
export function CheckRow({ label, checked, onPress, detail, onInfo, testID }: CheckRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  return (
    <View style={styles.checkRow}>
      <Pressable
        onPress={onPress}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={detail ? `${label}, ${detail}` : label}
        testID={testID}
        style={({ pressed }) => [styles.checkMain, look.rowStyle, pressed && { backgroundColor: look.pressed }]}
      >
        <View style={styles.checkMark}>
          {checked ? <PlatformIcon name="check" size={17} color={accent} strokeWidth={3} /> : null}
        </View>
        <View style={styles.checkWords}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
          {detail ? <Text style={[styles.optionDetail, { color: look.note }]}>{detail}</Text> : null}
        </View>
      </Pressable>
      {onInfo ? (
        <Pressable onPress={onInfo} style={styles.checkInfo} accessibilityRole="button" accessibilityLabel={`Details for ${label}`}>
          <PlatformIcon name="info" size={21} color={accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

interface SwitchRowProps {
  label: string;
  subtitle?: string;
  icon?: AppIconName;
  iconColor?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  testID?: string;
}

/** A setting that is on or off. */
export function SwitchRow({ label, subtitle, icon, iconColor, value, onValueChange, testID }: SwitchRowProps) {
  const { colors, accent } = useZealTheme();
  return (
    <ListRow
      label={label}
      subtitle={subtitle}
      icon={icon}
      iconColor={iconColor}
      trailing={
        <ZealSwitch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.border, true: withAlpha(accent, 0.6) }}
          ios_backgroundColor={colors.border}
          accessibilityLabel={label}
          testID={testID}
        />
      }
    />
  );
}

interface SliderRowProps {
  label: string;
  /** The current value in words, e.g. "45 min". */
  valueText: string;
  value: number;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  onValueChange: (value: number) => void;
  /** Track and thumb color. Default: the accent. */
  tint?: string;
  /** Lets the value be typed too: tap it, enter a number, and onCommit gets the text. */
  typed?: { onCommit: (raw: string) => void; keyboardType?: TextInputProps['keyboardType']; unit?: string; testID?: string };
}

/** A label and its value over a full-width slider. */
export function SliderRow({ label, valueText, tint, typed, ...slider }: SliderRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  const color = tint ?? accent;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const commit = () => {
    setEditing(false);
    if (draft.trim()) typed?.onCommit(draft);
  };
  return (
    <View style={[styles.sliderRow, look.native && styles.sliderRowNative]}>
      <View style={styles.sliderHead}>
        <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
        {typed ? (
          <TextInput
            value={editing ? draft : valueText}
            onFocus={() => { setDraft(valueText.replace(/[^0-9.:]/g, '')); setEditing(true); }}
            onChangeText={setDraft}
            onBlur={commit}
            onSubmitEditing={commit}
            keyboardType={typed.keyboardType ?? 'decimal-pad'}
            returnKeyType="done"
            selectTextOnFocus
            style={[styles.rowValue, styles.sliderTyped, { color: editing ? colors.text : accent }]}
            selectionColor={colors.text}
            accessibilityLabel={`${label}, tap to type`}
            testID={typed.testID}
          />
        ) : (
          <Text style={[styles.rowValue, { color: colors.textSecondary }]}>{valueText}</Text>
        )}
      </View>
      <CustomSlider
        {...slider}
        minimumTrackColor={color}
        maximumTrackColor={colors.border}
        thumbColor={color}
        style={styles.slider}
      />
    </View>
  );
}

interface FieldRowProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /** Unit shown after the value, e.g. "mi", "kcal", "bpm". */
  unit?: string;
}

/** A label with a right-aligned text field (numbers, short text). */
export function FieldRow({ label, unit, ...inputProps }: FieldRowProps) {
  const { colors } = useZealTheme();
  const look = useListLook();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.row, look.rowStyle]}>
      <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
      <View style={{ flex: 1 }} />
      <TextInput
        {...inputProps}
        onFocus={(e) => { setFocused(true); inputProps.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); inputProps.onBlur?.(e); }}
        style={[styles.fieldInput, { color: colors.text }]}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.text}
        textAlign="right"
        accessibilityLabel={label}
      />
      {unit ? (
        <Text style={[styles.rowValue, { color: focused ? colors.text : colors.textSecondary, marginLeft: 6 }]}>
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

export interface MenuOption {
  title: string;
  /** Second line shown under the option in the menu. */
  subtitle?: string;
}

interface MenuRowProps {
  label: string;
  options: MenuOption[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  /** Shown when nothing is selected (selectedIndex -1). */
  placeholder?: string;
  /** Always pop the menu out of the row, even where drawers slide options in as a page. */
  popup?: boolean;
  /** Beside the label, in lists whose other rows have one. Drawers only. */
  icon?: AppIconName;
  iconColor?: string;
  testID?: string;
}

/**
 * A choice from a short list, shown as its current value. Every picker row in the app is this one.
 * Inside a drawer it follows DEFAULT_PICKER_STYLE (theme/drawer.ts): 'page' slides the options in.
 * Otherwise it pops the system menu out of the row: builds with the native menu view get a UIMenu,
 * other iOS 27 builds the system action sheet, Android and older iOS expand under the row.
 */
export function MenuRow(props: MenuRowProps) {
  const host = useDrawerPickerHost();
  return DEFAULT_PICKER_STYLE === 'page' && host && !props.popup ? <PageMenuRow {...props} /> : <PopupMenuRow {...props} />;
}

/** Chevron row; the drawer around it shows the options. */
function PageMenuRow({ label, options, selectedIndex, onSelect, placeholder, icon, iconColor, testID }: MenuRowProps) {
  const host = useDrawerPickerHost()!;
  const id = useId();
  const value = options[selectedIndex]?.title ?? placeholder;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const spec = () => ({ id, title: label, options, selectedIndex, onSelect: (i: number) => onSelectRef.current(i) });
  const shown = host.shownId === id;

  // Keep an open page current (the check moves, a list that loads late fills in).
  const signature = JSON.stringify([label, selectedIndex, options]);
  useEffect(() => {
    if (shown) host.update(spec());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, signature]);

  // A row that goes away takes its page with it.
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const closeRef = useRef(host.close);
  closeRef.current = host.close;
  useEffect(() => () => { if (shownRef.current) closeRef.current(); }, []);

  return <ListRow label={label} icon={icon} iconColor={iconColor} value={value} chevron onPress={() => host.open(spec())} testID={testID} />;
}

function PopupMenuRow({ label, options, selectedIndex, onSelect, placeholder, testID }: MenuRowProps) {
  const { colors } = useZealTheme();
  const look = useListLook();
  const [expanded, setExpanded] = useState(false);
  const anchorRef = useRef<View>(null);
  const value = options[selectedIndex]?.title ?? placeholder;

  const openSystemSheet = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        // The sheet has no second line, so the description goes after the title.
        options: [
          ...options.map((o, i) => {
            const title = o.subtitle ? `${o.title} (${o.subtitle})` : o.title;
            return i === selectedIndex ? `✓ ${title}` : title;
          }),
          'Cancel',
        ],
        cancelButtonIndex: options.length,
        anchor: findNodeHandle(anchorRef.current) ?? undefined,
      },
      (i) => { if (i < options.length) onSelect(i); },
    );
  };

  const valueView = (
    <View ref={anchorRef} collapsable={false} style={styles.menuValue}>
      <Text style={[styles.rowValue, { color: colors.textSecondary }]} numberOfLines={1}>{value}</Text>
      <PlatformIcon name="chevron-up-down" size={13} color={colors.textMuted} style={styles.menuChevron} />
    </View>
  );

  if (!isMenuButtonAvailable && IS_IOS_27) {
    return (
      <Pressable
        onPress={openSystemSheet}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ?? ''}`}
        testID={testID}
        style={({ pressed }) => (pressed ? { backgroundColor: look.pressed } : null)}
      >
        <View style={[styles.row, look.rowStyle]}>
          <Text style={[styles.rowLabel, { color: colors.text }]} numberOfLines={1}>{label}</Text>
          <View style={{ flex: 1 }} />
          {valueView}
        </View>
      </Pressable>
    );
  }

  if (!isMenuButtonAvailable) {
    return (
      <ExpandRow label={label} value={value} expanded={expanded} onToggle={() => setExpanded((e) => !e)} testID={testID}>
        {options.map((o, i) => (
          <OptionRow
            key={o.title}
            label={o.title}
            detail={o.subtitle}
            selected={i === selectedIndex}
            onPress={() => { onSelect(i); setExpanded(false); }}
          />
        ))}
      </ExpandRow>
    );
  }

  return (
    <View testID={testID}>
      <View style={[styles.row, look.rowStyle]} importantForAccessibility="no-hide-descendants">
        <Text style={[styles.rowLabel, { color: colors.text }]} numberOfLines={1}>{label}</Text>
        <View style={{ flex: 1 }} />
        {valueView}
      </View>
      {/* The native button covers the right side of the row, so the menu opens beside the value. */}
      <MenuButton
        options={options}
        selectedIndex={selectedIndex}
        onSelect={onSelect}
        accessibilityLabel={`${label}, ${value ?? ''}`}
        style={styles.menuOverlay}
      />
    </View>
  );
}

interface DateRowProps {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  maximumDate?: Date;
  minimumDate?: Date;
  /** 'time' shows the compact time pill. */
  mode?: 'date' | 'time';
  testID?: string;
}

/**
 * A date or time. On iOS the picker opens inside the list, under the row: the
 * compact pill's floating calendar let the tap that closed it press whatever sat
 * underneath. Android uses the system dialog.
 */
export function DateRow({ label, value, onChange, maximumDate, minimumDate, mode = 'date', testID }: DateRowProps) {
  const { accent, isDark } = useZealTheme();
  const [open, setOpen] = useState(false);
  const valueText = mode === 'time'
    ? value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : value.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  if (Platform.OS !== 'ios') {
    return (
      <View testID={testID}>
        <ListRow label={label} value={valueText} chevron onPress={() => setOpen(true)} />
        {open ? (
          <DateTimePicker
            value={value}
            mode={mode}
            display={mode === 'time' ? 'default' : 'calendar'}
            maximumDate={maximumDate}
            minimumDate={minimumDate}
            onChange={(_e, d) => { setOpen(false); if (d) onChange(d); }}
          />
        ) : null}
      </View>
    );
  }

  return (
    <ExpandRow label={label} value={valueText} expanded={open} onToggle={() => setOpen((v) => !v)} testID={testID}>
      <View style={styles.datePickerWrap}>
        <DateTimePicker
          value={value}
          mode={mode}
          display={mode === 'time' ? 'spinner' : 'inline'}
          maximumDate={maximumDate}
          minimumDate={minimumDate}
          accentColor={accent}
          themeVariant={isDark ? 'dark' : 'light'}
          onChange={(_e, d) => { if (d) onChange(d); }}
        />
      </View>
    </ExpandRow>
  );
}

/** A search field as a row: magnifier, text, and a clear button once there is text. */
export function SearchRow({ value, onChangeText, plain, ...inputProps }: Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (value: string) => void;
  /** For a sheet that is not the shared drawer (a plain Modal), where the bottom-sheet input would throw. */
  plain?: boolean;
}) {
  const { colors } = useZealTheme();
  const look = useListLook();
  const Input = plain ? TextInput : SheetTextInput;
  return (
    <View style={[styles.row, look.rowStyle]}>
      <PlatformIcon name="search" size={16} color={colors.textSecondary} />
      <Input
        {...inputProps}
        value={value}
        onChangeText={onChangeText}
        style={[styles.searchInput, { color: colors.text }]}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.text}
        autoCorrect={false}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
          <PlatformIcon name="x" size={14} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A multi-line notes field that fills its row. */
export function NotesRow({ ...inputProps }: Omit<TextInputProps, 'style' | 'multiline'>) {
  const { colors } = useZealTheme();
  const look = useListLook();
  return (
    <View style={[styles.notesWrap, look.native && styles.notesWrapNative]}>
      <TextInput
        {...inputProps}
        multiline
        style={[styles.notesInput, { color: colors.text }]}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.text}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  datePickerWrap: { alignItems: 'center', paddingHorizontal: space[2] },
  checkRow: { flexDirection: 'row', alignItems: 'center' },
  checkMain: {
    flex: 1,
    minHeight: ROW_MIN_HEIGHT,
    paddingHorizontal: ROW_PADDING_H,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkMark: { width: 20, marginRight: space[3] },
  checkWords: { flex: 1 },
  checkInfo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: space[2] },
  section: { marginBottom: 22 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  titleInRow: { marginBottom: 0 },
  titleLeft: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  titleHint: { marginLeft: 8 },
  titleAccessory: { marginRight: drawerNative.rowPaddingH },
  sectionTitle: {
    ...IOS_TEXT.footnote,
    ...FONT.medium,
    letterSpacing: 0.3,
    marginLeft: 16,
    marginBottom: 7,
  },
  sectionFooter: {
    ...IOS_TEXT.footnote,
    ...FONT.regular,
    marginHorizontal: 16,
    marginTop: 7,
  },
  group: {
    borderRadius: drawerTheme.groupRadius,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: ROW_PADDING_H,
  },
  row: {
    minHeight: ROW_MIN_HEIGHT,
    paddingHorizontal: ROW_PADDING_H,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowLabel: {
    ...IOS_TEXT.body,
    ...FONT.regular,
  },
  rowValue: {
    ...IOS_TEXT.body,
    ...FONT.regular,
    flexShrink: 1,
  },
  expandBody: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionRow: {
    minHeight: 46,
    paddingLeft: ROW_PADDING_H,
    paddingRight: ROW_PADDING_H,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionDetail: {
    ...IOS_TEXT.footnote,
    ...FONT.regular,
    marginTop: 1,
  },
  fieldInput: {
    ...IOS_TEXT.body,
    ...FONT.regular,
    minWidth: 80,
    paddingVertical: 4,
  },
  labelWrap: { flexShrink: 1 },
  labelLine: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  spacer: { flex: 1, minWidth: 10 },
  sliderRow: { paddingHorizontal: ROW_PADDING_H, paddingTop: 12, paddingBottom: 6 },
  sliderRowNative: { paddingHorizontal: drawerNative.rowPaddingH },
  sliderTyped: { flex: 1, textAlign: 'right', padding: 0 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slider: { marginTop: 4 },
  menuValue: { flexDirection: 'row', alignItems: 'center' },
  menuChevron: { marginLeft: 6 },
  menuOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    left: '35%',
  },
  sectionNative: { marginBottom: drawerNative.sectionGap },
  sectionTitleNative: {
    ...IOS_TEXT.headline,
    ...FONT.semibold,
    letterSpacing: 0,
    marginLeft: drawerNative.rowPaddingH,
    marginBottom: 10,
  },
  sectionFooterNative: { marginHorizontal: drawerNative.rowPaddingH, marginTop: 8 },
  dividerNative: { marginLeft: drawerNative.rowPaddingH, marginRight: drawerNative.rowPaddingH },
  rowNative: {
    minHeight: drawerNative.rowMinHeight,
    paddingLeft: drawerNative.rowPaddingH,
    paddingRight: drawerNative.rowPaddingH,
  },
  searchInput: {
    ...IOS_TEXT.body,
    ...FONT.regular,
    lineHeight: undefined,
    flex: 1,
    marginHorizontal: 10,
    padding: 0,
  },
  notesWrap: {
    paddingHorizontal: ROW_PADDING_H,
    paddingVertical: 10,
    minHeight: 96,
  },
  notesWrapNative: { paddingHorizontal: drawerNative.rowPaddingH },
  notesInput: {
    ...IOS_TEXT.body,
    ...FONT.regular,
    minHeight: 76,
    textAlignVertical: 'top',
    padding: 0,
  },
});

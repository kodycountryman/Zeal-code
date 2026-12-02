// SHARED UI: grouped lists for drawers. Sizes live in theme/drawer.ts: edit there to change every drawer.
import React, { Children, Fragment, isValidElement, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  ActionSheetIOS,
  findNodeHandle,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { IS_IOS_27 } from '@/constants/platform';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/constants/typography';
import type { AppIconName } from '@/constants/iconMap';
import { drawer as drawerTheme, drawerNative } from '@/theme/drawer';
import { useDrawerLook } from '@/components/drawers/drawerLook';
import { MenuButton, isMenuButtonAvailable } from '@/modules/zeal-native-sheet/src';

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
// Inside a drawer with look="native" these draw like Apple's own sheets (theme/drawer.ts
// drawerNative); everywhere else they keep the classic look.
// ─────────────────────────────────────────────────────────────────

/** Sizes and fills of the surrounding drawer's look. */
function useListLook() {
  const native = useDrawerLook() === 'native';
  const { colors, isDark } = useZealTheme();
  const surface = drawerNative[isDark ? 'dark' : 'light'];
  return {
    native,
    group: native ? surface.group : colors.card,
    divider: native ? surface.divider : colors.border,
    pressed: native ? surface.pressed : `${colors.border}55`,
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
}

/** A rounded group of rows with hairline dividers between them. */
export function GroupedSection({ title, footer, children, style }: GroupedSectionProps) {
  const { colors } = useZealTheme();
  const look = useListLook();
  const rows = Children.toArray(children);

  return (
    <View style={[styles.section, look.native && styles.sectionNative, style]}>
      {title ? (
        <Text
          style={[
            styles.sectionTitle,
            look.native && styles.sectionTitleNative,
            { color: look.native ? colors.textSecondary : colors.textMuted },
          ]}
          accessibilityRole="header"
        >
          {look.native ? title : title.toUpperCase()}
        </Text>
      ) : null}
      <View style={[styles.group, look.native && styles.groupNative, { backgroundColor: look.group }]}>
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
        <Text style={[styles.sectionFooter, look.native && styles.sectionFooterNative, { color: colors.textMuted }]}>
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
  onPress?: () => void;
  destructive?: boolean;
  /** Custom trailing content (replaces value/chevron). */
  trailing?: React.ReactNode;
  testID?: string;
  accessibilityLabel?: string;
}

/** A single row: label on the left, value / chevron on the right. */
export function ListRow({
  label,
  value,
  chevron,
  icon,
  onPress,
  destructive,
  trailing,
  testID,
  accessibilityLabel,
}: ListRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  const chevronName: AppIconName =
    chevron === 'down' ? 'chevron-down' : chevron === 'up' ? 'chevron-up' : 'chevron-right';

  const content = (
    <View style={[styles.row, look.rowStyle]}>
      {icon ? <PlatformIcon name={icon} size={18} color={destructive ? '#ef4444' : accent} /> : null}
      <Text
        style={[styles.rowLabel, { color: destructive ? '#ef4444' : colors.text }, icon ? { marginLeft: 12 } : null]}
        numberOfLines={1}
      >
        {label}
      </Text>
      <View style={{ flex: 1 }} />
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
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}, ${value}` : label)}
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
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Smaller secondary text under the label. */
  detail?: string;
}

/** A choice row: checkmark on the right when selected. */
export function OptionRow({ label, selected, onPress, detail }: OptionRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.optionRow, look.rowStyle, pressed && { backgroundColor: look.pressed }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
        {detail ? <Text style={[styles.optionDetail, { color: colors.textMuted }]}>{detail}</Text> : null}
      </View>
      {selected ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} /> : null}
    </Pressable>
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
  testID?: string;
}

/**
 * A choice shown as its current value; tapping it pops the system menu out of the row.
 * Builds with the native menu view get a UIMenu; other iOS 27 builds get the system
 * action sheet anchored to the value; Android and older iOS expand under the row.
 */
export function MenuRow({ label, options, selectedIndex, onSelect, testID }: MenuRowProps) {
  const { colors } = useZealTheme();
  const look = useListLook();
  const [expanded, setExpanded] = useState(false);
  const anchorRef = useRef<View>(null);
  const value = options[selectedIndex]?.title;

  const openSystemSheet = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [...options.map((o, i) => (i === selectedIndex ? `✓ ${o.title}` : o.title)), 'Cancel'],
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

/** A multi-line notes field that fills its row. */
export function NotesRow({ ...inputProps }: Omit<TextInputProps, 'style' | 'multiline'>) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.notesWrap}>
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
  section: { marginBottom: 22 },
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
  groupNative: { borderRadius: drawerNative.groupRadius },
  dividerNative: { marginLeft: drawerNative.rowPaddingH, marginRight: drawerNative.rowPaddingH },
  rowNative: {
    minHeight: drawerNative.rowMinHeight,
    paddingLeft: drawerNative.rowPaddingH,
    paddingRight: drawerNative.rowPaddingH,
  },
  notesWrap: {
    paddingHorizontal: ROW_PADDING_H,
    paddingVertical: 10,
    minHeight: 96,
  },
  notesInput: {
    ...IOS_TEXT.body,
    ...FONT.regular,
    minHeight: 76,
    textAlignVertical: 'top',
    padding: 0,
  },
});

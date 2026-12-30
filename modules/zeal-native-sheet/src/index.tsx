import React from 'react';
import { Platform } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';

// ─────────────────────────────────────────────────────────────────
// Native views for the iOS 27+ interface. Each renders nothing where the
// native view isn't linked, so a missing module degrades instead of crashing.
// ─────────────────────────────────────────────────────────────────

function optionalNativeView<P>(viewName: string): React.ComponentType<P> | null {
  try {
    return requireNativeViewManager<P>('ZealNativeSheet', viewName);
  } catch {
    return null;
  }
}

/**
 * Whether the installed app really contains the view. requireNativeViewManager doesn't
 * throw for a view added after the build was made, so views with a fallback check this.
 */
function hasNativeView(viewName: string): boolean {
  const expo = (globalThis as { expo?: { getViewConfig?: (m: string, v: string) => unknown } }).expo;
  return !!expo?.getViewConfig?.('ZealNativeSheet', viewName);
}

// ── <SheetConfigurator> ──────────────────────────────────────────
// Configures the native sheet that presents it. Render it inside a React
// Native <Modal presentationStyle="pageSheet">. Without it the sheet just
// opens at the system's default (large) detent.

export type SheetDetent = 'medium' | 'large' | number;

interface SheetConfiguratorProps {
  /** Heights the sheet can rest at; numbers are heights in points. */
  detents: SheetDetent[];
  grabberVisible?: boolean;
  /** Let the system sheet material (Liquid Glass on iOS 26+) show through. */
  transparentBackground?: boolean;
}

interface NativeSheetConfiguratorProps {
  detents: string[];
  grabberVisible: boolean;
  transparentBackground: boolean;
  style: object;
}

const NativeSheetConfigurator = optionalNativeView<NativeSheetConfiguratorProps>('ZealSheetConfiguratorView');

export function SheetConfigurator({
  detents,
  grabberVisible = true,
  transparentBackground = false,
}: SheetConfiguratorProps) {
  if (!NativeSheetConfigurator) return null;
  return (
    <NativeSheetConfigurator
      detents={detents.map((d) => (typeof d === 'number' ? String(Math.round(d)) : d))}
      grabberVisible={grabberVisible}
      transparentBackground={transparentBackground}
      style={{ position: 'absolute', width: 0, height: 0 }}
    />
  );
}

// ── <TabBar> ─────────────────────────────────────────────────────
// The bottom bar laid out like the iOS Photos app: a glass pill of tabs pinned
// leading and a round glass "+" pinned trailing, on one row. The "+" opens a
// native menu of actions.

export interface TabBarTab {
  key: string;
  title: string;
  /** SF Symbol name. */
  symbol: string;
  /** SF Symbol shown while selected (defaults to `symbol`). */
  selectedSymbol?: string;
}

export interface TabBarAction {
  key: string;
  title: string;
  /** SF Symbol name. */
  symbol: string;
}

interface TabBarProps {
  tabs: TabBarTab[];
  selectedKey: string;
  actions: TabBarAction[];
  /** "#RRGGBB": selected-tab color. */
  tint?: string;
  /** "#RRGGBB": the "+" button. */
  plusTint?: string;
  /** "#RRGGBB": the mark on it (default white). */
  plusInk?: string;
  /** Hide the "+" so the caller can draw its own round action there. */
  plusHidden?: boolean;
  /** What the round menu button shows: "plus" (default) or "menu" (two lines). */
  plusIcon?: 'plus' | 'menu';
  /** Each tab's title under its icon. */
  showTitles?: boolean;
  onSelectTab: (key: string) => void;
  onSelectAction: (key: string) => void;
  /** Row height in points; the pill and the "+" circle are this tall. */
  height?: number;
}

interface NativeTabBarProps {
  tabs: { key: string; title: string; accessibilityTitle: string; symbol: string; selectedSymbol: string }[];
  selectedKey: string;
  actions: TabBarAction[];
  tint: string;
  plusTint: string;
  plusInk: string;
  plusHidden: boolean;
  plusIcon: string;
  showTitles: boolean;
  onSelectTab: (event: { nativeEvent: { key: string } }) => void;
  onSelectAction: (event: { nativeEvent: { key: string } }) => void;
  style: object;
}

const NativeTabBar = optionalNativeView<NativeTabBarProps>('ZealTabBarView');

export const isTabBarAvailable = NativeTabBar != null;

export function TabBar({
  tabs,
  selectedKey,
  actions,
  tint = '#f87116',
  plusTint = '#f87116',
  plusInk = '#ffffff',
  plusHidden = false,
  plusIcon = 'plus',
  showTitles = false,
  onSelectTab,
  onSelectAction,
  height = 62,
}: TabBarProps) {
  if (!NativeTabBar) return null;
  return (
    <NativeTabBar
      tabs={tabs.map((t) => ({ ...t, title: '', accessibilityTitle: t.title, selectedSymbol: t.selectedSymbol ?? t.symbol }))}
      selectedKey={selectedKey}
      actions={actions}
      tint={tint}
      plusTint={plusTint}
      plusInk={plusInk}
      plusHidden={plusHidden}
      plusIcon={plusIcon}
      showTitles={showTitles}
      onSelectTab={(event) => onSelectTab(event.nativeEvent.key)}
      onSelectAction={(event) => onSelectAction(event.nativeEvent.key)}
      style={{ height, alignSelf: 'stretch' }}
    />
  );
}

// ── <GlassButton> ────────────────────────────────────────────────
// A real UIButton: iOS 26+ prominent/regular glass, earlier filled/gray.
// Hugs its content unless `fullWidth` (stretches) or `diameter` (fixed circle,
// for icon-only buttons) is set.

export type GlassButtonKind = 'primary' | 'secondary' | 'tertiary';
export type GlassButtonSize = 'small' | 'medium' | 'large';

interface GlassButtonProps {
  title?: string;
  /** SF Symbol name. */
  symbol?: string;
  kind?: GlassButtonKind;
  /** "#RRGGBB" fill (primary) or text color (tertiary). */
  tint?: string;
  /** "#RRGGBB" words and symbol of a primary button (default white). */
  ink?: string;
  /** "#RRGGBB" color for just the SF Symbol, leaving the title's color alone. */
  iconTint?: string;
  destructive?: boolean;
  size?: GlassButtonSize;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Fixed width and height, for icon-only circles. */
  diameter?: number;
  onPress: () => void;
  style?: object;
  testID?: string;
  accessibilityLabel?: string;
}

interface NativeGlassButtonProps {
  title?: string;
  symbol?: string;
  kind: GlassButtonKind;
  tint: string;
  ink?: string;
  iconTint?: string;
  destructive: boolean;
  buttonSize: GlassButtonSize;
  loading: boolean;
  disabled: boolean;
  onButtonPress: () => void;
  onSize: (event: { nativeEvent: { width: number; height: number } }) => void;
  style: object;
  testID?: string;
  accessibilityLabel?: string;
  spokenLabel?: string;
}

const NativeGlassButton = optionalNativeView<NativeGlassButtonProps>('ZealGlassButtonView');

export const isGlassButtonAvailable = NativeGlassButton != null;

const DEFAULT_HEIGHT: Record<GlassButtonSize, number> = { small: 32, medium: 44, large: 54 };

/** Rough width of a button before the native size arrives (corrected immediately after). */
function estimateWidth(title?: string, symbol?: string): number {
  return (title ? title.length * 9 : 0) + (symbol ? 22 : 0) + 28;
}

export function GlassButton({
  title,
  symbol,
  kind = 'primary',
  tint = '#f87116',
  ink,
  iconTint,
  destructive = false,
  size = 'medium',
  loading = false,
  disabled = false,
  fullWidth = false,
  diameter,
  onPress,
  style,
  testID,
  accessibilityLabel,
}: GlassButtonProps) {
  const [natural, setNatural] = React.useState<{ width: number; height: number } | null>(null);
  if (!NativeGlassButton) return null;

  let frame: object;
  if (diameter) {
    frame = { width: diameter, height: diameter };
  } else if (fullWidth) {
    frame = { alignSelf: 'stretch', height: natural?.height ?? DEFAULT_HEIGHT[size] };
  } else if (natural) {
    frame = { width: natural.width, height: natural.height };
  } else {
    // Until the native button reports its natural size, use an estimate. It stays
    // fully visible: a glass effect created at opacity 0 never materializes.
    frame = { width: estimateWidth(title, symbol), height: DEFAULT_HEIGHT[size] };
  }

  return (
    <NativeGlassButton
      title={title}
      symbol={symbol}
      kind={kind}
      tint={tint}
      ink={ink}
      iconTint={iconTint}
      destructive={destructive}
      buttonSize={size}
      loading={loading}
      disabled={disabled}
      onButtonPress={onPress}
      onSize={(event) => setNatural(event.nativeEvent)}
      style={[frame, style] as unknown as object}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      spokenLabel={accessibilityLabel}
    />
  );
}

// ── <Slider> ─────────────────────────────────────────────────────
// A real UISlider, optionally stepped.

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
  onSlidingEnd?: (value: number) => void;
  /** "#RRGGBB" (alpha, if any, is dropped). */
  minTrackColor?: string;
  maxTrackColor?: string;
  style?: object;
}

interface NativeSliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  minTrackColor?: string;
  maxTrackColor?: string;
  onSliderChange: (event: { nativeEvent: { value: number } }) => void;
  onSliderEnd: (event: { nativeEvent: { value: number } }) => void;
  style: object;
}

const NativeSlider = optionalNativeView<NativeSliderProps>('ZealSliderView');

export const isSliderAvailable = NativeSlider != null;

export function Slider({
  value,
  min,
  max,
  step = 0,
  onValueChange,
  onSlidingEnd,
  minTrackColor,
  maxTrackColor,
  style,
}: SliderProps) {
  if (!NativeSlider) return null;
  return (
    <NativeSlider
      value={value}
      min={min}
      max={max}
      step={step}
      minTrackColor={minTrackColor}
      maxTrackColor={maxTrackColor}
      onSliderChange={(event) => onValueChange(event.nativeEvent.value)}
      onSliderEnd={(event) => onSlidingEnd?.(event.nativeEvent.value)}
      style={[{ height: 40, alignSelf: 'stretch' }, style] as unknown as object}
    />
  );
}

// ── <SegmentedControl> ───────────────────────────────────────────
// A real UISegmentedControl with SF Symbol segments.

export interface SegmentedControlItem {
  /** SF Symbol name. */
  symbol: string;
  /** Accessibility label. */
  label: string;
}

interface SegmentedControlProps {
  items: SegmentedControlItem[];
  selectedIndex: number;
  /** "#RRGGBB": color of the selected symbol. */
  tint?: string;
  onChange: (index: number) => void;
  style?: object;
}

interface NativeSegmentedControlProps {
  items: SegmentedControlItem[];
  selectedIndex: number;
  tint: string;
  onSegmentChange: (event: { nativeEvent: { index: number } }) => void;
  style: object;
}

const NativeSegmentedControl = optionalNativeView<NativeSegmentedControlProps>('ZealSegmentedControlView');

export const isSegmentedControlAvailable = NativeSegmentedControl != null;

export function SegmentedControl({ items, selectedIndex, tint = '#f87116', onChange, style }: SegmentedControlProps) {
  if (!NativeSegmentedControl) return null;
  return (
    <NativeSegmentedControl
      items={items}
      selectedIndex={selectedIndex}
      tint={tint}
      onSegmentChange={(event) => onChange(event.nativeEvent.index)}
      style={[{ width: 96, height: 34 }, style] as unknown as object}
    />
  );
}

// ── <MenuButton> ─────────────────────────────────────────────────
// An invisible button that opens the system pop-up menu. Lay it over whatever
// shows the current value.

interface MenuButtonProps {
  /** With `section`, options are grouped under that heading and `selected` ticks one in each. */
  options: { title: string; subtitle?: string; section?: string; selected?: boolean }[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  accessibilityLabel?: string;
  style?: object;
}

interface NativeMenuButtonProps {
  options: Record<string, string>[];
  selectedIndex: number;
  label: string;
  onMenuSelect: (event: { nativeEvent: { index: number } }) => void;
  style?: object;
}

const NativeMenuButton = optionalNativeView<NativeMenuButtonProps>('ZealMenuButtonView');

/** False on builds made before the view existed, and on Android. */
export const isMenuButtonAvailable =
  Platform.OS === 'ios' && NativeMenuButton != null && hasNativeView('ZealMenuButtonView');

export function MenuButton({ options, selectedIndex, onSelect, accessibilityLabel = '', style }: MenuButtonProps) {
  if (!NativeMenuButton) return null;
  return (
    <NativeMenuButton
      options={options.map((o): Record<string, string> => ({
        title: o.title,
        ...(o.subtitle ? { subtitle: o.subtitle } : null),
        ...(o.section ? { section: o.section, on: o.selected ? '1' : '0' } : null),
      }))}
      selectedIndex={selectedIndex}
      label={accessibilityLabel}
      onMenuSelect={(event) => onSelect(event.nativeEvent.index)}
      style={style}
    />
  );
}

import React, { useRef, useState, useCallback, useEffect } from 'react';
import { View, Text } from 'react-native';
// The gesture-handler list claims the touch, so a sheet or page behind the wheel does not scroll while a finger is on it
// (Android and phones below iOS 27, where the sheet's own scroll could win). Phase 30.
import { FlatList, GestureHandlerRootView } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { WHITE } from '@/theme/color';

type WheelPickerValue = number | string;

interface WheelPickerProps<T extends WheelPickerValue = number> {
  values: T[];
  selectedValue: T;
  onValueChange: (value: T) => void;
  width?: number;
  textColor?: string;
  mutedColor?: string;
  accentColor?: string;
  bgColor?: string;
  visibleItems?: number;
  suffix?: string;
  formatValue?: (v: T) => string;
  itemHeight?: number;
  /** Font size of the selected value (others scale with it). Default 22. */
  selectedFontSize?: number;
  scrollEnabled?: boolean;
  /** Lets a parent drive the wheel itself (its own drag gesture): moves the list to an offset. */
  scrollRef?: React.MutableRefObject<WheelScroller | null>;
}

export type WheelScroller = { scrollTo: (offset: number, animated: boolean) => void };

const ITEM_H = 44;

function findClosestIndex<T extends WheelPickerValue>(values: T[], target: T): number {
  if (values.length === 0) return 0;
  if (typeof target !== 'number') {
    const exact = values.findIndex(v => v === target);
    return exact >= 0 ? exact : 0;
  }
  let best = 0;
  let bestDist = typeof values[0] === 'number' ? Math.abs(values[0] - target) : Number.POSITIVE_INFINITY;
  for (let i = 1; i < values.length; i++) {
    const value = values[i];
    const d = typeof value === 'number' ? Math.abs(value - target) : Number.POSITIVE_INFINITY;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

export default function WheelPicker<T extends WheelPickerValue = number>({
  values,
  selectedValue,
  onValueChange,
  width,
  visibleItems = 3,
  suffix = '',
  formatValue,
  textColor = WHITE,
  bgColor,
  itemHeight = ITEM_H,
  selectedFontSize = 22,
  scrollEnabled = true,
  scrollRef,
}: WheelPickerProps<T>) {
  const itemH = itemHeight;
  const listRef = useRef<FlatList<T>>(null);
  useEffect(() => {
    if (!scrollRef) return;
    scrollRef.current = { scrollTo: (offset, animated) => listRef.current?.scrollToOffset({ offset, animated }) };
    return () => { scrollRef.current = null; };
  }, [scrollRef]);
  const initIndex = findClosestIndex(values, selectedValue);
  const [selIdx, setSelIdx] = useState<number>(initIndex);
  const lastEmitted = useRef<number>(-1);

  const padding = itemH * Math.floor(visibleItems / 2);
  const containerH = itemH * visibleItems;

  // O(1) layout — required for accurate scrollToOffset and virtualization
  const getItemLayout = useCallback((_: any, index: number) => ({
    length: itemH,
    offset: itemH * index,
    index,
  }), [itemH]);


  // Re-snap when selectedValue changes externally — always instant, no animation
  useEffect(() => {
    const idx = findClosestIndex(values, selectedValue);
    setSelIdx(idx);
    listRef.current?.scrollToOffset({ offset: idx * itemH, animated: false });
  }, [selectedValue, values, itemH]);

  const onScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const y = e.nativeEvent?.contentOffset?.y ?? 0;
    const idx = Math.round(y / itemH);
    const clamped = Math.max(0, Math.min(idx, values.length - 1));
    if (clamped !== lastEmitted.current) {
      lastEmitted.current = clamped;
      setSelIdx(clamped);
    }
  }, [values.length, itemH]);

  const onEnd = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const y = e.nativeEvent?.contentOffset?.y ?? 0;
    const idx = Math.round(y / itemH);
    const clamped = Math.max(0, Math.min(idx, values.length - 1));
    setSelIdx(clamped);
    onValueChange(values[clamped]);
  }, [values, onValueChange, itemH]);

  const renderItem = useCallback(({ item: val, index: i }: { item: T; index: number }) => {
    const dist = Math.abs(i - selIdx);
    const opacity = dist === 0 ? 1 : dist === 1 ? 0.35 : 0;
    const fontSize = dist === 0 ? selectedFontSize : Math.round(selectedFontSize * 0.72);
    const fontWeight = dist === 0 ? ('800' as const) : ('400' as const);
    const displayText = formatValue ? formatValue(val) : `${val}${suffix}`;
    return (
      <View style={{ height: itemH, justifyContent: 'center', alignItems: 'center' }}>
        <Text
          style={{
            fontSize,
            opacity,
            fontWeight,
            color: textColor,
            textAlign: 'center',
            letterSpacing: -0.3,
          }}
        >
          {displayText}
        </Text>
      </View>
    );
  }, [selIdx, formatValue, suffix, textColor, itemH, selectedFontSize]);

  const Spacer = useCallback(() => <View style={{ height: padding }} />, [padding]);

  const containerStyle = width
    ? { width, height: containerH, overflow: 'hidden' as const }
    : { alignSelf: 'stretch' as const, height: containerH, overflow: 'hidden' as const };

  const fadeColor = bgColor ?? 'transparent';
  // Fade to the same color with no opacity: 'transparent' is clear black and leaves a dark band.
  const fadeClear = /^#[0-9a-f]{6}$/i.test(fadeColor) ? `${fadeColor}00` : 'transparent';

  return (
    // Its own gesture root: inside a React Native Modal on Android the app's root does not reach the wheel.
    <GestureHandlerRootView style={[containerStyle, bgColor ? { backgroundColor: bgColor } : undefined]}>
      <FlatList
        ref={listRef}
        data={values}
        keyExtractor={(_, i) => String(i)}
        renderItem={renderItem}
        // Redraw rows when the centre value moves so the number in the middle is always the bold one.
        extraData={selIdx}
        getItemLayout={getItemLayout}
        initialScrollIndex={initIndex}
        showsVerticalScrollIndicator={false}
        snapToInterval={itemH}
        decelerationRate={0.993}
        onScroll={onScroll}
        onMomentumScrollEnd={onEnd}
        onScrollEndDrag={onEnd}
        scrollEventThrottle={16}
        scrollEnabled={scrollEnabled}
        nestedScrollEnabled
        ListHeaderComponent={Spacer}
        ListFooterComponent={Spacer}
        // Keep only the visible window + a small buffer — anything beyond is unmounted
        windowSize={5}
        initialNumToRender={visibleItems + 2}
        maxToRenderPerBatch={visibleItems + 2}
        removeClippedSubviews={false}
      />

      {/* Fade gradients — only when there are adjacent rows visible to fade */}
      {visibleItems > 1 && (
        <>
          <LinearGradient
            colors={[fadeColor, fadeClear]}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: itemH, zIndex: 3 }}
            pointerEvents="none"
          />
          <LinearGradient
            colors={[fadeClear, fadeColor]}
            style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: itemH, zIndex: 3 }}
            pointerEvents="none"
          />
        </>
      )}
    </GestureHandlerRootView>
  );
}

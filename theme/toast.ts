// SHARED TOKENS: toast look and timing. Edit here to restyle every toast.
// Used by: components/LoggedWorkoutToast.tsx (future: the shared toast host).
import { radius } from './shape';
import { FONT, IOS_TEXT } from './type';

export const toast = {
  radius: radius.toast,
  paddingH: 18,
  paddingV: 14,
  gap: 12,
  /** How long a toast stays on screen. */
  visibleMs: 5500,
  fill: { dark: 'rgba(38,38,38,0.94)', light: 'rgba(255,255,255,0.94)' },
  blur: { dark: 70, light: 55 },
  /** Distance above the bottom safe area so it clears the dock. */
  aboveDock: 78,
  fadeInMs: 220,
  fadeOutMs: 180,
  /** Text styles inside a toast. */
  titleText: { ...IOS_TEXT.callout, ...FONT.semibold },
  messageText: { ...IOS_TEXT.footnote, ...FONT.regular },
  actionText: { ...IOS_TEXT.callout, ...FONT.semibold },
} as const;

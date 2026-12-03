// SHARED: the one way to ask "are you sure?" or show a notice. Wraps the native alert so every
// screen uses the same call and a future restyle (custom sheet) is a change in this file only.
import { Alert } from 'react-native';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button (delete, discard). */
  destructive?: boolean;
}

/** Resolves true if the user confirmed, false if they cancelled or dismissed. */
export function confirm(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      opts.title,
      opts.message,
      [
        { text: opts.cancelLabel ?? 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: opts.confirmLabel ?? 'OK', style: opts.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** A one-button message. */
export function notice(title: string, message?: string): Promise<void> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [{ text: 'OK', onPress: () => resolve() }], { cancelable: true, onDismiss: () => resolve() });
  });
}

export interface ChoiceOption {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

/** A question with several answers plus a cancel button. iOS only for more than two answers: Android alerts stop at three buttons. */
export function askChoice(title: string, message: string | undefined, options: ChoiceOption[], onCancel?: () => void, cancelLabel = 'Cancel'): void {
  Alert.alert(title, message, [
    ...options.map((o) => ({
      text: o.label,
      style: o.destructive ? ('destructive' as const) : ('default' as const),
      onPress: o.onPress,
    })),
    { text: cancelLabel, style: 'cancel' as const, onPress: onCancel },
  ]);
}

export interface TextPromptOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  defaultValue?: string;
  onSubmit: (value: string) => void;
  onCancel?: () => void;
}

/** A question answered by typing. iOS only: Android has no system text prompt. */
export function askText(opts: TextPromptOptions): void {
  Alert.prompt(
    opts.title,
    opts.message,
    [
      { text: 'Cancel', style: 'cancel', onPress: () => opts.onCancel?.() },
      { text: opts.confirmLabel ?? 'OK', onPress: (value?: string) => opts.onSubmit(value ?? '') },
    ],
    'plain-text',
    opts.defaultValue,
  );
}

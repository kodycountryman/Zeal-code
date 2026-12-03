import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, ON_ACCENT } from '@/theme/color';
import { radius, space } from '@/theme/shape';
import { text, FONT } from '@/theme/type';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // TODO: send to Sentry/Crashlytics once integrated
    console.error('[ErrorBoundary] Uncaught error:', error, info.componentStack);
  }

  private handleRestart = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.emoji}>⚠️</Text>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.message}>
            The app hit an unexpected error. Tap below to try again.
          </Text>
          <TouchableOpacity style={styles.button} onPress={this.handleRestart} activeOpacity={0.8}>
            <Text style={styles.buttonText}>Restart App</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

// Fixed dark tokens: this screen shows when the app (and its theme provider) may have crashed.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emoji: { fontSize: text.heroNumber.fontSize, marginBottom: space[4] },
  title: {
    ...text.title,
    color: Colors.dark.text,
    marginBottom: space[2],
    textAlign: 'center',
  },
  message: {
    ...text.subhead,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  button: {
    backgroundColor: ON_ACCENT,
    borderRadius: radius.button,
    paddingVertical: 14,
    paddingHorizontal: 40,
  },
  buttonText: {
    ...text.subhead,
    ...FONT.bold,
    color: Colors.dark.background,
  },
});

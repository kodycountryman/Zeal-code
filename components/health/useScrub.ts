// Touch a graph and slide: reports where the finger is until it lifts. A mostly vertical drag
// is left to the sheet's scrolling.
import { Gesture } from 'react-native-gesture-handler';

export function useScrub(onMove: (x: number) => void, onEnd: () => void) {
  return Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-4, 4])
    .failOffsetY([-12, 12])
    .onBegin((e) => onMove(e.x))
    .onUpdate((e) => onMove(e.x))
    .onFinalize(onEnd);
}

import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useZealTheme } from "@/context/AppContext";
import { GUTTER, space, TOUCH_MIN } from "@/theme/shape";
import { text } from "@/theme/type";

export default function NotFoundScreen() {
  const { colors, accent } = useZealTheme();
  return (
    <>
      <Stack.Screen options={{ title: "Not found" }} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[text.title, { color: colors.text }]}>This screen doesn&apos;t exist.</Text>

        <Link href="/" style={styles.link}>
          <Text style={[text.body, { color: accent }]}>Go to home screen</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: GUTTER,
  },
  link: {
    marginTop: space[4],
    minHeight: TOUCH_MIN,
  },
});

import { Stack } from 'expo-router';

export default function TvLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="setup" />
      <Stack.Screen name="main" />
    </Stack>
  );
}

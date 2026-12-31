import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { start } from '../state/store';
import { useTheme } from '../ui/theme';

/** Puts Today below a screen that was opened with a link, so there is a way back to it. */
export const unstable_settings = { initialRouteName: 'index' };

export default function Layout() {
  const theme = useTheme();
  useEffect(start, []);
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="tasks" options={{ title: 'All tasks' }} />
        <Stack.Screen name="progress" options={{ title: 'Progress' }} />
        <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
        <Stack.Screen name="share/index" options={{ title: 'Sharing' }} />
        <Stack.Screen name="share/new" options={{ title: 'Share tasks' }} />
        <Stack.Screen name="share/import" options={{ title: 'Enter a code' }} />
        <Stack.Screen name="share/[id]" options={{ title: 'Compare' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
      </Stack>
    </>
  );
}

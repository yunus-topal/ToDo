import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Field, Input } from './controls';
import { useTheme } from './theme';

export function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 20 + insets.bottom }}
    >
      {children}
    </ScrollView>
  );
}

export function Note({ children, error }: { children: ReactNode; error?: boolean }) {
  const theme = useTheme();
  return (
    <Text style={{ color: error ? theme.danger : theme.muted, fontSize: 16, lineHeight: 23 }}>
      {children}
    </Text>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        padding: 16,
        gap: 10,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.card,
      }}
    >
      {children}
    </View>
  );
}

export function CardTitle({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{children}</Text>;
}

export function SignInFirst({ reason }: { reason: string }) {
  return (
    <>
      <Note>{reason}</Note>
      <Button label="Sign in or create an account" onPress={() => router.push('/account')} />
    </>
  );
}

export function NameField(props: { value: string; onChange: (name: string) => void }) {
  return (
    <Field label="Your name" hint="Others see this name. Your email address stays private.">
      <Input
        accessibilityLabel="Your name"
        maxLength={40}
        value={props.value}
        onChangeText={props.onChange}
      />
    </Field>
  );
}

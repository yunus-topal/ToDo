import { useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';

import { signIn, signOut, signUp, syncNow, useAppState } from '../state/store';
import { supabase } from '../sync/supabase';
import { Button, Field, Input } from '../ui/controls';
import { useTheme } from '../ui/theme';

const STATUS = {
  idle: 'Your tasks are synced.',
  syncing: 'Syncing…',
  failed: "Couldn't sync. Your changes are safe on this phone and will be sent later.",
};

export default function AccountScreen() {
  const theme = useTheme();
  const { account, syncStatus } = useAppState();
  const text = { color: theme.muted, fontSize: 16, lineHeight: 23 };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 20, gap: 16 }}
    >
      {!supabase ? (
        <Text style={text}>
          Sync isn&apos;t set up in this build. Your tasks are stored on this phone only.
        </Text>
      ) : account ? (
        <>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{account}</Text>
          <Text style={text}>{STATUS[syncStatus]}</Text>
          <Button
            label="Sync now"
            disabled={syncStatus === 'syncing'}
            onPress={() => void syncNow()}
          />
          <Button label="Sign out" onPress={confirmSignOut} />
        </>
      ) : (
        <SignInForm />
      )}
    </ScrollView>
  );
}

function confirmSignOut() {
  Alert.alert('Sign out?', 'Your tasks are removed from this phone but stay in your account.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Sign out',
      onPress: async () => {
        if (!(await signOut())) {
          Alert.alert(
            "Couldn't sign out",
            'Connect to the internet so your changes can sync first.',
          );
        }
      },
    },
  ]);
}

function SignInForm() {
  const theme = useTheme();
  const { linkMessage } = useAppState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const shown = message ?? linkMessage;
  const [busy, setBusy] = useState(false);
  const ready = email.includes('@') && password.length >= 6 && !busy;

  async function submit(action: typeof signIn) {
    setBusy(true);
    setMessage(null);
    setMessage(await action(email.trim(), password));
    setBusy(false);
  }

  return (
    <>
      <Text style={{ color: theme.muted, fontSize: 16, lineHeight: 23 }}>
        Sign in to back up your tasks and use them on another phone. Tasks you already have here are
        added to your account.
      </Text>
      <Field label="Email">
        <Input
          accessibilityLabel="Email"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
      </Field>
      <Field label="Password" hint="At least 6 characters.">
        <Input
          accessibilityLabel="Password"
          autoCapitalize="none"
          autoComplete="password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
      </Field>
      {shown ? <Text style={{ color: theme.text, fontSize: 16 }}>{shown}</Text> : null}
      <Button kind="primary" label="Sign in" disabled={!ready} onPress={() => submit(signIn)} />
      <Button label="Create account" disabled={!ready} onPress={() => submit(signUp)} />
    </>
  );
}

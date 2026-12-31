import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Share as ShareMenu, View } from 'react-native';

import { formatCode, shareMessage, type Share } from '../../domain/sharing';
import { useAppState } from '../../state/store';
import { leaveShare, myShares } from '../../sync/sharing';
import { Button, Row } from '../../ui/controls';
import { Card, CardTitle, Note, Page, SignInFirst } from '../../ui/sharing';
import { useAction } from '../../ui/useAction';

export default function SharingScreen() {
  const { account } = useAppState();
  const [shares, setShares] = useState<Share[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!account) return;
    try {
      setShares(await myShares());
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [account]);
  useFocusEffect(useCallback(() => void load(), [load]));

  return (
    <Page>
      <Row>
        <Button label="Enter a code" onPress={() => router.push('/share/import')} />
        {account ? (
          <Button kind="primary" label="Share tasks" onPress={() => router.push('/share/new')} />
        ) : null}
      </Row>
      {!account ? (
        <SignInFirst reason="You can add tasks from a code without an account. To share your own tasks or compare results, sign in first." />
      ) : loadError ? (
        <Note error>{loadError}</Note>
      ) : shares === null ? (
        <Note>Loading…</Note>
      ) : shares.length === 0 ? (
        <Note>You aren&apos;t sharing anything yet.</Note>
      ) : (
        shares.map((share) => <ShareCard key={share.id} share={share} onChanged={load} />)
      )}
    </Page>
  );
}

function ShareCard({ share, onChanged }: { share: Share; onChanged: () => Promise<void> }) {
  const { error, run } = useAction();
  const { code, titles, others } = share;

  function confirmStop() {
    const text = code
      ? 'The code stops working and nobody can compare any more. Everyone keeps their own tasks.'
      : `You and ${share.name} no longer see each other's results. You keep your tasks.`;
    Alert.alert(code ? 'Stop sharing?' : 'Stop comparing?', text, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            await leaveShare(share.id);
            await onChanged();
          }),
      },
    ]);
  }

  return (
    <Card>
      <View style={{ gap: 2 }}>
        <CardTitle>{titles.join(', ')}</CardTitle>
        <Note>{code ? `Shared by you, code ${formatCode(code)}` : `From ${share.name}`}</Note>
        {share.compare ? (
          <Note>
            {others.length > 0
              ? `Comparing with ${others.join(', ')}`
              : 'Nobody has started comparing yet.'}
          </Note>
        ) : null}
      </View>
      <Row>
        {share.compare && others.length > 0 ? (
          <Button
            kind="primary"
            label="Compare"
            onPress={() => router.push({ pathname: '/share/[id]', params: { id: share.id } })}
          />
        ) : null}
        {code ? (
          <Button
            label="Send code"
            onPress={() => void ShareMenu.share({ message: shareMessage(titles, code) })}
          />
        ) : null}
        <Button kind="danger" label="Stop" onPress={confirmStop} />
      </Row>
      {error ? <Note error>{error}</Note> : null}
    </Card>
  );
}

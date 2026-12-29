import { router } from 'expo-router';
import { useState } from 'react';

import { describeShared, findCode, importDraft, type SharePreview } from '../../domain/sharing';
import {
  createTasks,
  getDisplayName,
  saveDisplayName,
  syncNow,
  useAppState,
} from '../../state/store';
import { getShare, joinShare } from '../../sync/sharing';
import { CheckRow } from '../../ui/CheckRow';
import { Button, Field, Input } from '../../ui/controls';
import { NameField, Note, Page, SignInFirst } from '../../ui/sharing';
import { useAction } from '../../ui/useAction';

type Found = SharePreview & { code: string };

export default function ImportScreen() {
  const [found, setFound] = useState<Found | null>(null);
  /** The new tasks, in the order of the shared ones. null for tasks that were left out. */
  const [added, setAdded] = useState<(string | null)[] | null>(null);

  if (!found) return <EnterCode onFound={setFound} />;
  if (!added) return <ChooseTasks share={found} onAdded={setAdded} />;
  return <StartComparing share={found} taskIds={added} />;
}

function EnterCode({ onFound }: { onFound: (found: Found) => void }) {
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const code = findCode(text);
  const search = () =>
    run(async () => {
      if (code) onFound({ ...(await getShare(code)), code });
    });
  return (
    <Page>
      <Field label="Code" hint="You can also paste the whole message you got.">
        <Input
          autoFocus
          accessibilityLabel="Code"
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="ABCDE-12345"
          value={text}
          onChangeText={setText}
          onSubmitEditing={search}
        />
      </Field>
      {error ? <Note error>{error}</Note> : null}
      <Button
        kind="primary"
        label={busy ? 'Looking…' : 'Show tasks'}
        disabled={busy || !code}
        onPress={search}
      />
    </Page>
  );
}

function ChooseTasks(props: { share: Found; onAdded: (ids: (string | null)[]) => void }) {
  const { share } = props;
  const { today } = useAppState();
  const [chosen, setChosen] = useState(() => share.tasks.map(() => true));
  const count = chosen.filter(Boolean).length;

  function add() {
    const ids = createTasks(
      share.tasks.filter((_, i) => chosen[i]).map((t) => importDraft(t, today)),
    );
    if (!share.compare) return router.back();
    const next = ids.values();
    props.onAdded(chosen.map((on) => (on ? next.next().value! : null)));
  }

  return (
    <Page>
      <Field
        label={`${share.name} shared ${share.tasks.length === 1 ? 'a task' : 'these tasks'}`}
        hint="You get your own copy, which you can change."
      >
        {share.tasks.map((task, i) => (
          <CheckRow
            key={i}
            title={task.title}
            details={describeShared(task)}
            checked={chosen[i]}
            onPress={() => setChosen(chosen.map((on, j) => (i === j ? !on : on)))}
          />
        ))}
      </Field>
      <Button
        kind="primary"
        label={count === 1 ? 'Add 1 task' : `Add ${count} tasks`}
        disabled={count === 0}
        onPress={add}
      />
    </Page>
  );
}

function StartComparing({ share, taskIds }: { share: Found; taskIds: (string | null)[] }) {
  const { account } = useAppState();
  const [name, setName] = useState(getDisplayName);
  const { busy, error, run } = useAction();

  const join = () =>
    run(async () => {
      saveDisplayName(name.trim());
      // The server only accepts tasks that are already in the account.
      if (!(await syncNow())) throw new Error("Couldn't sync your tasks. Check your connection.");
      await joinShare(share.code, name.trim(), taskIds);
      router.replace('/share');
    });

  return (
    <Page>
      <Note>
        The tasks are in your list. {share.name} also invites you to compare results. If you start,
        everyone who compares with this code sees your name and what you log for these tasks, and
        you see theirs. You can stop at any time under Sharing.
      </Note>
      {account ? (
        <>
          <NameField value={name} onChange={setName} />
          {error ? <Note error>{error}</Note> : null}
          <Button
            kind="primary"
            label={busy ? 'Starting…' : 'Start comparing'}
            disabled={busy || name.trim() === ''}
            onPress={join}
          />
        </>
      ) : (
        <SignInFirst reason="To compare, sign in first and then come back to this screen." />
      )}
      <Button label="Not now" onPress={() => router.back()} />
    </Page>
  );
}

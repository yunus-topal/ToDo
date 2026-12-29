import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share as ShareMenu, View } from 'react-native';

import { describeShared, formatCode, shareMessage } from '../../domain/sharing';
import { currentVersion } from '../../domain/tasks';
import { getDisplayName, saveDisplayName, syncNow, useAppState } from '../../state/store';
import { createShare } from '../../sync/sharing';
import { CheckRow } from '../../ui/CheckRow';
import { Button, Field } from '../../ui/controls';
import { Card, CardTitle, NameField, Note, Page, SignInFirst } from '../../ui/sharing';
import { useAction } from '../../ui/useAction';

export default function NewShareScreen() {
  const { task: first } = useLocalSearchParams<{ task?: string }>();
  const { account, tasks } = useAppState();
  const [chosen, setChosen] = useState<string[]>(first ? [first] : []);
  const [name, setName] = useState(getDisplayName);
  const [compare, setCompare] = useState(false);
  const [done, setDone] = useState<{ code: string; titles: string[] } | null>(null);
  const { busy, error, run } = useAction();

  if (!account) {
    return (
      <Page>
        <SignInFirst reason="Sign in first, so that your tasks can be shared from your account." />
      </Page>
    );
  }
  if (done) {
    return (
      <Page>
        <Card>
          <CardTitle>{done.titles.join(', ')}</CardTitle>
          <Note>Your code is {formatCode(done.code)}. Anyone who has it can add these tasks.</Note>
          <Button
            kind="primary"
            label="Send code"
            onPress={() => void ShareMenu.share({ message: shareMessage(done.titles, done.code) })}
          />
          <Button label="Done" onPress={() => router.back()} />
        </Card>
      </Page>
    );
  }

  const options = tasks.filter((t) => t.archivedOn === null || t.id === first);
  const selected = options.filter((t) => chosen.includes(t.id));
  const toggle = (id: string) =>
    setChosen(chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]);

  const share = () =>
    run(async () => {
      saveDisplayName(name.trim());
      // The server copies the tasks from the account, so they have to be there first.
      if (!(await syncNow())) throw new Error("Couldn't sync your tasks. Check your connection.");
      const code = await createShare(
        selected.map((t) => t.id),
        name.trim(),
        compare,
      );
      setDone({ code, titles: selected.map((t) => t.title) });
    });

  return (
    <Page>
      <Field
        label="Which tasks?"
        hint="Others get the name, target and repeat rule. Labels and reminders stay private."
      >
        {options.map((task) => (
          <CheckRow
            key={task.id}
            title={task.title}
            details={describeShared({ ...task, ...currentVersion(task) })}
            checked={chosen.includes(task.id)}
            onPress={() => toggle(task.id)}
          />
        ))}
        {options.length === 0 ? <Note>You have no tasks to share yet.</Note> : null}
      </Field>
      <NameField value={name} onChange={setName} />
      <CheckRow
        title="Compare results"
        details="Everyone with the code can choose to compare. They then see what you logged for these tasks, including earlier results, and you see theirs."
        checked={compare}
        onPress={() => setCompare(!compare)}
      />
      {error ? <Note error>{error}</Note> : null}
      <View>
        <Button
          kind="primary"
          label={busy ? 'Creating a code…' : 'Create a code'}
          disabled={busy || selected.length === 0 || name.trim() === ''}
          onPress={share}
        />
      </View>
    </Page>
  );
}

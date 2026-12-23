# Todo

An Android app for repeating tasks, where each task can have a completion rate instead of a plain yes or no. Reading 20 minutes against a target of 15 is 133%, and a missed day is 0%.

## Install it on your phone

Every push builds the app. Open the latest **Android app** run under **Actions**, download `todo-app`, unzip it and open `app-release.apk` on your phone. Installing a newer build keeps your tasks.

## Work on it

```sh
npm install
npm test            # rules, percentages, reminders and sync
npm run typecheck
npm run android     # needs Android Studio and a phone or emulator
```

## How it fits together

- `src/domain` holds the repeat rules, percentages and reminder planning. It has no dependencies.
- `src/data` stores everything in SQLite on the phone, so the app works offline and without an account.
- `src/sync` copies changes to and from a server. `SyncBackend` in `sync.ts` is all a different host would need to implement. The newest edit wins.
- `src/reminders` schedules notifications on the phone.
- `src/app` and `src/ui` are the screens.
- `supabase/migrations` is the server's database. Row level security limits each account to its own rows.

Editing a task's rule or target takes effect from today. Earlier days keep the rule and target they had.

Reminders are scheduled for the next 60 days (200 at most) and topped up whenever the app opens.

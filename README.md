# Todo

An Android app for repeating tasks, where each task can have a completion rate instead of a plain yes or no. Reading 20 minutes against a target of 15 is 133%, and a missed day is 0%.

## Install it on your phone

Open the latest [release](https://github.com/yunus-topal/ToDo/releases/latest) on your phone, download the APK and open it. Installing a newer version keeps your tasks.

Every push also builds the app. To try a change before it is released, open its **Android app** run under **Actions**, download `todo-app`, unzip it and open `app-release.apk`.

## Make a release

1. Raise `version` and `versionCode` in `app.json` and merge that to `main`. Android refuses to install a lower `versionCode` over a higher one.
2. Under **Actions**, choose **Release**, then **Run workflow** on `main`.

It runs the tests, builds the app, and publishes a release named after the version with the APK attached. GitHub only shows the button when `main` is the default branch.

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
- `src/widget` is the home screen widget. A tap on it runs `handler.ts` in the background, even when the app is closed, and writes to the same database.
- `src/app` and `src/ui` are the screens.
- `supabase/migrations` is the server's database. Row level security limits each account to its own rows.

## Home screen widget

Long-press the home screen, choose Widgets, and add **Today** from Todo. It lists the day's tasks with unfinished ones first.

- Tapping a yes or no task ticks it, and **+1** adds 1 to a period task.
- Tapping any other task opens the app to log an amount.

The widget updates with every change on the phone. Android also refreshes it every 30 minutes, so a new day can take that long to show. Taps made while the app is closed sync the next time it opens.

## Two kinds of task

- **On certain days:** every X days, chosen weekdays, days of the month, or once. Each day it is due has its own result.
- **Over a period:** a target for each week, month, or block of days, weeks or months. It is open on every day, stays visible after the target is reached, and starts again at 0 in the next period.

Amounts are always stored on the day they were logged. A period's result is the sum of its days, so nothing has to run when a period ends and every past period can be worked out again.

A task keeps a list of versions, each with a rule, a target and the day it starts. Editing adds a version from today, or from the start of the current period for a period task. Earlier results keep the rule and target they had.

## Progress

The progress screen covers a range of days and shows an average, how many results were reached or missed, and a chart for each task. The rules are in `src/domain/progress.ts`:

- A missed day or period counts as 0%.
- Today and the current period only count once their target is reached. Until then they are shown as still open.
- A period belongs to the range that holds its last day.
- The overall average counts every task equally. All one-off tasks together count as one.
- Time a task spent archived doesn't count, and neither does a period cut short by archiving or an edit, unless its target was reached.

## Labels

A task can have any number of labels, chosen in the task editor. A label exists as long as a task uses it. Today, All tasks and Progress can be filtered by one or more labels, which shows tasks that have any of them.

A label has one color everywhere. Until you pick one in the task editor, the color follows from the label's name.

## Today screen

Each task is one line. The ring shows how much is done, with a letter on the right for how often the task repeats: D, W or M, or for example 2W for every two weeks. Tapping the ring of a period task adds 1. Tapping anywhere else ticks a yes or no task, or opens the sheet to log an amount.

## Sharing

Under Tasks, Sharing, a signed-in user can share tasks with a code. Whoever enters it gets their own copy, also without an account. The share holds a copy of each task's name, unit, target and rule, but no labels, reminders or results.

If the owner allows it, people with the code can also choose to compare. Everyone who does sees the others' rules and logged amounts for the shared tasks, and nothing else. The owner can stop the share for everyone, and anyone else can leave it.

The share tables are in the `private` schema, which the API can't reach. The functions in the sharing migration are the only way in, and each checks what the caller may see. The app works out everyone's percentages itself, with the same rules as the progress screen. It checks everything other people send before using it, because a broken rule could otherwise stop the app from opening.

## Accounts

New accounts have to confirm their email address. The link in the email opens `todo://account`, which signs the user in. For this, the Supabase project needs `todo://account` as its **Site URL** and in its **Redirect URLs**, both under Authentication, URL Configuration. Otherwise the link confirms the address but then opens `http://localhost:3000`, Supabase's default.

## Reminders

Reminders are scheduled for the next 60 days (200 at most) and topped up whenever the app opens. A period task reminds you daily until its target is reached, except on days that already have something logged. The app asks Android for exact alarms, because without them a reminder can arrive up to an hour late. Google Play only allows that permission for some kinds of app, so check its rules before publishing there.

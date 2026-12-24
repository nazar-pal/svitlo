# Maestro E2E Tests

End-to-end tests for the iOS development build, run with [Maestro](https://maestro.dev).

## Layout

```
.maestro/
├── config.yaml         # workspace config (appId, flow glob)
├── flows/              # one file per user-facing test
│   ├── account/
│   ├── auth/
│   ├── generators/
│   ├── maintenance/
│   ├── navigation/
│   └── organization/
├── scenarios/          # steps of the scripts in e2e/scenarios, not run on their own
└── subflows/           # reusable building blocks called via runFlow
```

Top-level `flows/` are the actual tests. `subflows/` are not run directly —
they exist to be invoked from a flow with `runFlow:`. Maestro picks up
everything matching `flows/**` (see `config.yaml`).

## Running locally

You need Docker, Java 17 or later and one booted English iOS simulator. Maestro
itself is not installed by hand: `e2e/maestro.sh` downloads the version the
flows were written for on first use and runs it.

In separate terminals:

```bash
bun run e2e:backend       # throwaway Postgres + PowerSync in Docker
bun run e2e:dev           # the app server, pointed at that backend
bun run ai:stub           # stands in for Google Gemini
```

Then:

```bash
bun run e2e:app           # put a matching development app on the simulator
bun run e2e               # all flows
bun run e2e:auth          # one category
bun run e2e:smoke         # only flows tagged "smoke"
bun run e2e:scenarios     # checks that need a fault in the backend, see below
bun run e2e:backend:down  # stop the backend and erase its data
```

The stub answers from fixtures, which is what the flows expect. To try an answer
of your own by hand, start it with `bun run ai:stub --queue .expo/ai-queue`: it
writes each prompt to that folder and waits for you to put an answer next to it
(see the comment at the top of `scripts/ai-stub-server.ts`).

The backend applies the migrations and the sync config only when it is created.
After either has changed, run `bun run e2e:backend:down` and then
`bun run e2e:backend`.

`bun run e2e:app` builds the development app only when the native code of the
checkout has changed since the last build: a new native package, a patch or a
change to `app.config.ts`. Such a build regenerates the `ios` folder. The flows
and scenarios refuse to start while the app on the simulator is out of date,
because an old app fails in ways that look like bugs.

The flows run one after another, and a failed flow is run a second time, since
a busy machine loses typed characters and is slow to deliver the first bundle.
A flow that passed only on its second run is named at the end.

Two settings, both read from the environment:

- `METRO_PORT`: when port 8081 is taken, give `bun run e2e:dev` and the runs
  the same other port, for example `METRO_PORT=8082 bun run e2e`.
- `E2E_DEVICE`: when more than one simulator is booted, the id of the one to
  use (`xcrun simctl list devices booted`).

To call Maestro directly, for one flow or with other options, use the wrapper:
`e2e/maestro.sh --device <id> test -e METRO_PORT=8082 .maestro/flows/auth/sign-out.yaml`.

Every flow signs up its own user, so flows do not depend on each other.

### Scenarios

A flow can only do what a user can. The scripts in `e2e/scenarios` also reach
into the local backend, to check what the app does when something goes wrong
there:

| scenario                | the fault                                   | what is checked                                          |
| ----------------------- | ------------------------------------------- | -------------------------------------------------------- |
| `outage`                | the database is unreachable                 | a run made meanwhile is saved once it is back            |
| `stalled-sign-out`      | the database connection hangs               | signing out does not wait for the upload that cannot end |
| `refused-write`         | the database refuses a new run              | the app lists the run, with its generator and time       |
| `deleted-while-editing` | a record is deleted while its sheet is open | the sheet keeps the typed text and reports the loss      |
| `cold-start-link`       | none: a link opens the app from a stop      | the linked sheet opens over the home screen              |

`bun run e2e:scenarios` runs all of them and `bun run e2e:scenarios outage`
only the one named. They pause and change parts of the backend, so run nothing
else against it at the same time. To add one, write `e2e/scenarios/<name>.sh`
with the helpers of `e2e/lib.sh`, and put its Maestro steps in
`.maestro/scenarios/<name>/`.

## Environment isolation — IMPORTANT

`bun run e2e:dev` takes its settings from `e2e/backend/local.env`, which wins
over `.env.local`. Do not run the flows against `bun run dev` or the server that
a plain `bun run ios` starts: they use the database in `.env.local`, and the
flows create users and delete accounts. The `bun run e2e` commands and
`bun run e2e:scenarios` refuse to start when the server on `METRO_PORT` was not
started by `bun run e2e:dev`. Calling `e2e/maestro.sh` or a script in
`e2e/scenarios` directly skips this check.

## Authoring conventions

### Use testIDs over text

Maestro maps React Native `testID` to iOS `accessibilityIdentifier`. Always
prefer `tapOn: { id: '...' }` over a literal English string — translated
copy or copy edits will silently break text-based assertions.

```yaml
# good
- tapOn:
    id: 'header-submit'

# bad — breaks if i18n changes
- tapOn: 'Save'
```

Exceptions:

- React Native `Alert.alert` buttons (e.g. the destructive confirm in
  `delete-generator.yaml`) — RN's `Alert` API does not accept `testID`, so
  the button label is the only selector. These labels are translated via
  i18next, but `subflows/launch-dev-app.yaml` forces the app locale to
  English with `-AppleLanguages (en)` / `-AppleLocale en_US` launch
  arguments, so `t('common.delete')` deterministically renders as "Delete"
  on any simulator. Remaining risk: an English copy edit (e.g. "Delete" →
  "Remove") would silently break the flow. Accept this rather than
  replacing `Alert.alert` with a custom dialog.
- System UI strings outside the app ("Open" in the iOS "Open in App?"
  dialog) — these follow the simulator language, not the app language, and
  the launch arguments above do not reach them. Run the suite on an English
  simulator.
- The tabs. `NativeTabs.Trigger` accepts a `testID`, but react-native-screens
  has an open bug on iOS 26 where it does not reach the tab buttons when the
  tabs mount after the first render, as they do here after signing in
  ([react-native-screens#4748](https://github.com/software-mansion/react-native-screens/issues/4748)).
  Tap them by label; the labels follow the forced English locale.

### testID naming

```
<area>-<element>[-<value>]
```

Examples actually used in this app:

- `home-screen`, `members-screen`, `drawer-content`
- `header-submit`, `drawer-toggle`, `drawer-sign-out`
- `home-actions-menu`, `home-action-settings`, `home-action-maintenance`
- `drawer-org-${name}`, `drawer-create-org`
- `drawer-org-menu-${name}`, `drawer-org-action-rename`
- `email-auth-name-input`, `email-auth-email-input`, `email-auth-toggle-mode`
- `create-gen-title-input`, `create-gen-manual-mode`, `create-gen-ai-mode`
- `home-start-stop-button`, `home-status-label` (only on the current card)
- `drawer-privacy-policy`, `drawer-delete-account`
- `invitation-accept`, `invitation-decline`, `sync-rejections`
- `gen-settings-title-input`, `gen-settings-delete`
- `create-template-name-input`, `create-template-hours-input`

### The `output.*` contract

Subflows that generate state (a fresh email, a generator title, an org name)
write it to `output.*` so the parent flow can reference the same value
later. Always **default** the value with `||` so callers can override:

```yaml
- evalScript: ${output.orgName = output.orgName || 'Test Org ' + Date.now()}
```

Currently set by subflows:

| subflow                         | output                                        |
| ------------------------------- | --------------------------------------------- |
| `sign-up-fresh-user.yaml`       | `output.email`, `output.userName`             |
| `create-test-generator.yaml`    | `output.genTitle`, `output.genModel`          |
| `start-ai-prefill.yaml`         | `output.genTitle`, `output.genModel`          |
| `create-test-template.yaml`     | `output.templateName`, `output.templateHours` |
| `record-test-maintenance.yaml`  | `output.recordNotes`                          |
| `create-test-organization.yaml` | `output.orgName`                              |

`output.*` keys persist through chained `runFlow:` calls within the same
parent flow. Be careful with name collisions if you nest more than two
levels.

### iOS-specific gotchas captured in flows

Several flows have load-bearing comments about iOS quirks. Read them before
editing:

- **Password autofill** — the password fields use
  `textContentType="oneTimeCode"`, because iOS otherwise suggests a strong
  password that swallows typed text.
- **Dev menu** — `launch-dev-app.yaml` opens the app with `disableAutoLaunch`
  and `disableFab`, so the Expo dev menu never covers the app.
- **LogBox** — `bun run e2e:dev` turns the error toasts off, because they cover
  the tab bar and take the next tab tap. When a flow fails, look for errors in
  the terminal of the app server. A crash still opens LogBox full screen.
- **ListGroup accessibility labels** — HeroUI Native's `ListGroup.Item`
  rolls children into a single iOS accessibility label like
  `"icon, Title, Description"`. Use a regex when matching by text:
  `tapOn: { text: '.*${output.templateName}.*' }`.
- **Closing the keyboard** — Maestro's `hideKeyboard` swipes in the middle of
  the screen on iOS, which can fire other gestures. The forms show a keyboard
  toolbar, so tap its Done button instead, as
  `subflows/create-test-template.yaml` does:
  `tapOn: { id: 'keyboard.toolbar.done' }`.
- **Submit buttons that move** — a half-height sheet grows when the keyboard
  opens, and for a moment iOS still reports its submit button at the old
  place, so a tap right after typing can miss. `subflows/submit-sheet.yaml`
  taps until the sheet has closed; use it after typing in such a sheet.

## Tags

Flows declare `tags:` in their frontmatter. Current tags:

- `account` `auth` `generators` `maintenance` `navigation` `organization` —
  category tags, one per flow; `team` and `ai` mark flows across categories
- `smoke` — quickest "is anything totally broken" run

`bun run e2e:smoke` filters by the `smoke` tag.

## Known gaps

1. **Not in CI.** GitHub Actions runs the unit and integration tests; these
   flows need a macOS runner with a simulator, so they run locally.
2. **iOS only.** The web target is landing-only and Android is not a target.
3. **Sign in with Apple is not covered.** The simulator cannot complete it
   without an Apple account, so the flows use the development-only email form.

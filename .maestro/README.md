# Maestro E2E Tests

End-to-end tests for the iOS development build, run with [Maestro](https://maestro.dev).

## Layout

```
.maestro/
├── config.yaml         # workspace config (appId, flow glob)
├── flows/              # one file per user-facing scenario
│   ├── account/
│   ├── auth/
│   ├── generators/
│   ├── maintenance/
│   ├── navigation/
│   └── organization/
├── outage/             # steps of e2e/backend-outage.sh, not run on their own
└── subflows/           # reusable building blocks called via runFlow
```

Top-level `flows/` are the actual tests. `subflows/` are not run directly —
they exist to be invoked from a flow with `runFlow:`. Maestro picks up
everything matching `flows/**` (see `config.yaml`).

## Running locally

Install [Maestro](https://docs.maestro.dev/getting-started/installing-maestro)
2.14 or later and Docker, boot an English iOS simulator, and install the dev
build on it once with `bun run ios --no-bundler`. Then, in separate terminals:

```bash
bun run e2e:backend       # throwaway Postgres + PowerSync in Docker
bun run e2e:dev           # the app server, pointed at that backend
bun run ai:stub           # stands in for Google Gemini
```

```bash
bun run e2e               # all flows
bun run e2e:auth          # one category
bun run e2e:smoke         # only flows tagged "smoke"
bun run e2e:outage        # nothing is lost when the database goes away
bun run e2e:backend:down  # stop the backend and erase its data
```

When port 8081 is taken, start the app server with `METRO_PORT=8082 bun run
e2e:dev` and pass the same port to Maestro: `bun run e2e -e METRO_PORT=8082`.

To run faster, boot two simulators and split the flows between them:
`maestro --device <id>,<id> test --shard-split 2 .maestro/`.

Every flow signs up its own user, so flows do not depend on each other.

## Environment isolation — IMPORTANT

`bun run e2e:dev` takes its settings from `e2e/backend/local.env`, which wins
over `.env.local`. Do not run the flows against `bun run dev` or the server that
a plain `bun run ios` starts: they use the database in `.env.local`, and the
flows create users and delete accounts.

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

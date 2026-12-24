# Known limitations

Each behaviour below was found in a code review, examined with a prototype or a
test, and left as it is on purpose. A review should not report it again unless
the condition under "Look again when" has come true. When one is fixed, or the
code it describes changes, update or delete its entry.

## Sync and offline

### PowerSync is connected with the older connector form

Where: `src/lib/powersync/connector.ts` (`createPowerSyncConnector`,
`abortSyncRequests`), `src/lib/app-startup/runtime.ts`,
`src/lib/auth/sign-out.ts`.

The app passes one `PowerSyncBackendConnector` object to `powersync.connect()`.
PowerSync 2 also accepts a newer form, and its typings say there is a plan to
deprecate the older one. With the older form PowerSync does not pass an abort
signal to `uploadData`, so the app calls `abortSyncRequests()` before it
disconnects.

Why it stays: the older form works and is not marked as deprecated, and
`abortSyncRequests()` covers the missing signal. The newer form needs the
PowerSync address before it starts downloading, but the app receives that
address from the server together with the token.

Look again when a PowerSync release marks `PowerSyncBackendConnector` as
deprecated or removes it.

### A failed keychain read at launch can erase the "Changes not saved" list

Where: `src/lib/auth/session/provider.tsx` (the identity read on mount),
`src/lib/auth/session/reducer.ts` (`derivePhase`),
`src/lib/powersync/sync-outbox-context.tsx`, `src/lib/powersync/sync-outbox.ts`
(`clear`).

When `storage.read()` fails at launch, the app continues as if no identity were
stored, so the phase can become `anonymous` until the account is confirmed
again. `SyncOutboxProvider` treats `anonymous` as signed out and calls
`outbox.clear()`, which deletes the list and its saved copy.

Why it stays: it needs a keychain error at launch together with a list the user
has not cleared. Such an error most likely means the device is locked, and the
app has no background mode or push notifications that could start it then. This
comes from reading the code, not from tests on devices. The fix that was tried
adds another state to the sign-in logic, and clearing the list only during
sign-out could show one account's list to the next account.

Look again when a user reports the sign-in screen at launch without having
signed out, when `[auth] could not read the stored identity` appears in a device
log, or when the app gains a way to start while the device is locked.

### A refused new generator also lists each of its maintenance tasks

Where: `src/lib/powersync/connector.ts` (`uploadData`),
`src/lib/powersync/upload-ops.ts` (`withoutCascadedDeletes`),
`src/lib/powersync/sync-outbox.ts` (`recordRejection`),
`src/components/sync-rejections.tsx`.

A new generator and its tasks are saved in one transaction but uploaded one by
one. If the server refuses the generator, it refuses every task too, and each
refusal is stored on its own. A refused generator with 8 tasks shows as "9
changes could not be synced", with the generator below its tasks.

Why it stays: the tasks really were not saved, and a refused new generator is
rare, because the app checks the same rules first. The fix that was tried also
changed the filter that decides which deletes are uploaded.

Look again when users report confusing lists of refused changes after adding a
generator, or when `withoutCascadedDeletes` changes for another reason.

### A saved maintenance record can be reported as refused when it is sent again

Where: `src/data/server/api/routers/powersync/handlers/maintenance-records.ts`
(the insert branch of `handleMaintenanceRecords`). `handlers/sessions.ts`
(`insertSession`) handles the same situation for runs.

When the server saves a new maintenance record but its answer never reaches the
phone, the phone sends the record again. The insert branch checks access to the
generator without first looking whether the record is already stored. If the
user lost access between the two attempts, the app reports "Not added" although
the record is saved.

Why it stays: the answer must be lost and the access removed before the retry.
The record is safe on the server; at worst someone enters the same maintenance
twice. The fix is on the server only, so it needs no app release.

Look again when users report records listed as not added that exist on the
server, or when the insert branch changes for another reason.

## Sign-out and account deletion

### Deleting an account does not warn about changes that are not uploaded yet

Where: `src/lib/auth/use-delete-account.ts`, `src/lib/auth/session/provider.tsx`
(`discardLocalAccount`), `account.deleteDesc` in `src/lib/i18n/en.ts` and
`uk.ts`.

After the server has deleted the account, the app clears the local database,
including changes still waiting to be uploaded. The confirmation dialog does not
mention them, while sign-out does warn.

Why it stays: deletion is refused offline and with an expired session, so the
queue is usually empty by then. Organizations the user manages are deleted
anyway, so a lost change matters only in someone else's organization. Waiting
for the queue could block the deletion, and a warning would not help a user
whose queue is stuck.

Look again when account deletion becomes possible offline or with an expired
session, or when a user reports a change lost in someone else's organization
after deleting their account.

### Sign-out clears the local database before it waits for the server

Where: `src/lib/auth/sign-out.ts` (`disconnectAndSignOut`),
`src/lib/auth/session/provider.tsx` (`discard`),
`src/components/create-org-dialog.tsx`,
`src/data/client/mutations/organizations.ts` (`createOrganization`).

Sign-out and account deletion clear the local database first, then wait up to 5
seconds for the server, and only then leave the signed-in screens. A change
saved during that wait would stay in the upload queue for the next account on
the device. Creating an organization is the only change that can still start
then, and `CreateOrgDialog` hides its form once the user's row is gone.

Why it stays: every other client mutation first checks data that the clearing
has removed, so it is refused. Clearing last would be worse: closing the app
during the wait would leave the user's data on the device after they confirmed
the sign-out.

Look again when a client mutation is added without a check on local data, when
`createOrganization` is called from anywhere other than `CreateOrgDialog`, or
when the order of steps in `disconnectAndSignOut` changes.

## Organizations and invitations

### Old invitations can keep a value in the unused `invitee_user_id` column

Where: `invitations.inviteeUserId` in both `db-schema/organizations.ts` files,
`src/data/server/api/routers/powersync/handlers/invitations.ts`,
`powersync/sync-config.yaml`.

The server now always writes null to `invitee_user_id`, but the server for app
version 1.0.7 filled it, and no migration clears those values. The column is
still in both schemas and still synced, although nothing in the current code
reads it. Version 1.0.7 chooses an invitation's label from this column, so it
shows "Waiting for user to sign up" for every invitation created by the current
server, even when the invited person already has an account. Accepting the
invitation still works.

Why it stays: the value is an internal id that nothing uses, and it goes away
with the invitation. Removing the column needs a PowerSync deploy and would
affect version 1.0.7, whose members screen still reads it.

Look again when no active devices run version 1.0.7, or when new code starts to
read `invitee_user_id`.

### The selected organization can change by itself

Where: `src/lib/organization/use-selected-org.tsx` (`SelectedOrgProvider`),
`src/lib/organization/use-user-orgs.ts`.

The app remembers the id of the selected organization on the phone. If that
organization is no longer in the user's list, the app shows the oldest one in
the list but does not save it as the new choice. If an even older organization
syncs in later, the selection jumps to it.

Why it stays: the selected organization must be gone and an older one must
arrive afterwards. No data is lost, and one tap in the drawer corrects it. Two
of the fixes that were tried stopped the app from returning to an organization
when the server refuses to delete it.

Look again when users report that the selected organization changes by itself,
or when the way `SelectedOrgProvider` stores the selection changes.

### Drawer buttons are not shielded from the tap that closes a menu

Where: `src/components/navigation/drawer-org-section.tsx`,
`src/components/navigation/drawer-footer.tsx`,
`src/components/native-tap-overlay.tsx`.

On iOS 26 the tap that closes a SwiftUI menu can also press the React Native
button under it. The home, maintenance and activity screens are protected by
`NativeTapOverlay`; the rows and footer buttons of the drawer are not.

Why it stays: it was not reproduced in the drawer on iOS 26.5 or iOS 27.0
simulators, where a tap on another organization, "Create Organization",
"Privacy Policy", "Sign Out" or "Delete Account" only closed the menu.
Protecting the drawer would add a SwiftUI host to every row and change what
VoiceOver and the Maestro flows see.

Look again when closing an organization's menu also presses the button under
the tap, on any iOS version.

## Forms and screens

### Hours fields are filled in with a decimal dot in the Ukrainian interface

Where: `src/screens/generator/settings/screen.tsx`,
`src/screens/maintenance/edit-template/screen.tsx`,
`src/screens/generator/create/lib/editable-item.ts`,
`src/lib/utils/parse-decimal.ts`.

When the app fills an hours field with a saved or suggested number, it uses
`String()`, so the separator is always a dot. A Ukrainian user who saved 1,5
sees 1.5 on reopening the form, while labels elsewhere show 1,5. Saving works
with either separator, because `parseDecimal` accepts both.

Why it stays: this was a close decision. The difference is only visual, and a
fix needs a separator for each app language plus a helper that every decimal
field must remember to use.

Look again when users report the dot as confusing, when a shared number input is
added, or when `parseDecimal` stops accepting both separators.

### `useForm` has its own double-submit guard

Where: `src/lib/hooks/forms/use-form.ts` (`submit`),
`src/lib/hooks/use-single-flight.ts`.

`submit` ignores a second call while the first is still saving, with its own
`inFlightRef`, although `useSingleFlight` provides the same kind of guard.

Why it stays: wrapping `submit` in `useSingleFlight` was tried, and
`isSubmitting` would then also turn on for an unchanged form or a failed
validation, which changes the submit code of every form for no gain to users.

Look again the next time either guard needs a change.

### Two activity screens repeat the rule for who can edit an entry

Where: `src/screens/(tabs)/activity/lib/use-activity-data.ts`,
`src/screens/generator/activity/screen.tsx`, `src/data/shared/authz/policy.ts`
(`isOwnerOrGeneratorAdmin`).

Both activity lists write the shared rule again as
`admin || ownerUserId === userId` to decide which rows offer edit and delete.

Why it stays: the copies only decide what the lists show; the app and the server
check the shared rule before anything is saved. A shared helper needed more code
than the two lines it replaced.

Look again when `isOwnerOrGeneratorAdmin` changes, or when a third screen needs
the same check.

### Dialogs use their own blur overlay

Where: `src/components/blur-dialog-overlay.tsx` and the five dialogs that use
it.

`BlurDialogOverlay` puts a `BlurView` from `expo-blur` inside the default
`Dialog.Overlay`. `heroui-native` also offers `variant="blur"`, which is not
used.

Why it stays: the library's variant drops the backdrop colour and blurs more
strongly, so switching would change the look of five dialogs with no gain.

Look again when the dialogs are redesigned, or when a `heroui-native` upgrade
breaks `BlurDialogOverlay`.

## Server

### The waitlist route has its own helper for grouping caller addresses

Where: `src/data/server/caller-address.ts` (`callerNetwork`),
`src/app/api/waitlist+api.ts`, `src/data/server/auth.ts`.

The waitlist route uses `callerNetwork` to turn the caller's address into the
key it counts requests by. Better Auth does the same job for its own limit with
`getIP`, so the logic exists twice.

Why it stays: the helper is 17 lines with its own test, and the two limits never
share a key. Importing `getIP` from `better-auth/api` made the route's bundle
about 62% larger, and the smaller import comes from a package that
`package.json` does not list.

Look again when a Better Auth upgrade offers `getIP` from a small module of a
package that `package.json` lists.

### The rate limits take the caller's address from `X-Real-IP` without a live check

Where: `src/app/api/waitlist+api.ts`, `src/data/server/auth.ts`
(`ipAddressHeaders`).

The waitlist limit and Better Auth's limit count requests by the `X-Real-IP`
header. The EAS Hosting documentation says that the host adds this header to
every request and that it holds the address of the original caller. It does not
say what happens to an `X-Real-IP` that the caller sends. If the host passed
such a value on, a caller could get a new limit with every request.

Why it stays: this is the header the host's documentation tells API routes to
read, and `X-Forwarded-For` is a list that the caller can extend. The answer
needs a deployed server, and the app has no route that returns the header.

Look again after the first deploy of this server: send seven sign-ups to
`/api/waitlist` within a minute, each with a different made-up `X-Real-IP`
(`11.0.0.1`, `12.0.0.1`, …) and one email address of your own. The sixth and
seventh must be answered with 429. If all seven are accepted, the host keeps
the caller's value and the limits need another source for the address.

## Website

### An app address opened in a browser ends up with two sets of head tags

Where: `src/app/_layout.tsx` (the `Stack.Protected` guard),
`src/components/web-page-head.tsx`.

The addresses of app screens, such as `/sign-in` and `/re-auth`, lead to the
landing page on the website. The exported file for such an address is the
landing page with one title, description and canonical link. In the browser the
page then holds each of them twice, with the same content, and the landing page
appears after a blank moment of about a third of a second.

Why it stays: the cause is in expo-router 58. It exports the page that the
guard redirects to, but the first render in the browser at a blocked address is
not that page, so React leaves the exported tags in place and adds its own when
the landing page mounts. Nothing links to these addresses, crawlers read the
exported file, and its canonical link points to `/`. Removing the extra tags
from `WebPageHead` would need an effect that edits `<head>` behind React.

Look again when expo-router is upgraded (open `/sign-in` and count the `<title>`
elements), or when the website starts linking to an address of the app.

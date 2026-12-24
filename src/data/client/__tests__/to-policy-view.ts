// Parity helper for the policy suites: reactive `PolicyView` drops any extras
// a rule returns, so project the async adapter's result the same way before
// comparing the two.
export function toPolicyView(check: { ok: boolean; code?: string }) {
  return check.ok
    ? { status: 'ready', ok: true }
    : { status: 'ready', ok: false, code: check.code }
}

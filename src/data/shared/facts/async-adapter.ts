import type { Decision, FactLookup } from './port'

// Common "policy result" shape a rule may return. Rules may carry extra
// fields on the success branch (e.g. `acceptInvitationPolicy` returns
// `{ ok: true, invitation }`); the adapter returns the caller's own `Result`,
// so mutation apply callbacks can read `checkOk.<field>` directly. `code` is
// typed as `string` so authz decisions (which emit `NOT_AUTHORIZED`, a code
// intentionally outside the user-facing `ParamFreeMutationErrorCode` union)
// compose with the adapter uniformly.
export type RuleResult =
  { ok: true; [k: string]: unknown } | { ok: false; code: string }

// Walks a decision's plan in declaration order, short-circuiting any entry
// whose `input()` returns null (leaves the fact as `undefined` in the
// merged facts object). Lookups run sequentially even when independent —
// a deliberate trade of a small latency cost (2-3 plan entries per
// decision) for one execution order shared with the reactive adapter,
// whose hook rules force sequential resolution anyway. After all lookups
// settle, invokes `rule` and returns its result unchanged.
export async function runDecisionAsync<Args, Facts, Result extends RuleResult>(
  decision: Decision<Args, Facts, Result>,
  args: Args,
  lookup: FactLookup
): Promise<Result> {
  const facts: Record<string, unknown> = {}
  for (const entry of decision.plan) {
    const input = entry.input(args, facts as Partial<Facts>)
    if (input === null) continue
    facts[entry.alias] = await lookup(entry.key, input)
  }

  return decision.rule(args, facts as Facts)
}

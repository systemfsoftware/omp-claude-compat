import { describe, it } from '@effect/vitest'
import { Exit, Match, Option, Result } from 'effect'
import { Schema as S } from 'effect'
import * as Arbitrary from 'effect/Arbitrary'
import { HookOutputFromStdout, type ParsedHookOutput } from '../hooks.schema.js'
import { InterpretHookCommand, interpretHookResult } from '../interpret-hook-result.workflow.js'

const parseHookOutput = S.decodeUnknownExit(HookOutputFromStdout)

const parsedOf = (stdout: string): Option.Option<ParsedHookOutput> =>
  Exit.match(parseHookOutput(stdout), {
    onFailure: () => Option.none(),
    onSuccess: Option.some,
  })

const event = Arbitrary.schema(
  S.Literals(['PreToolUse', 'PostToolUse', 'SessionStart', 'UserPromptSubmit', 'SessionEnd']),
)

const concat = (head: ReadonlyArray<string>, rest: ReadonlyArray<string>, maxLength: number) =>
  Arbitrary.map(
    Arbitrary.schema(S.Tuple([S.Literals(head), S.Array(S.Literals(rest)).check(S.isMaxLength(maxLength))])),
    ([first, others]) => first + others.join(''),
  )

const blankChars = [' ', '\n', '\t', '\r']

const blankStdout = Arbitrary.map(
  Arbitrary.schema(S.Array(S.Literals(blankChars)).check(S.isMaxLength(6))),
  (cs) => cs.join(''),
)

const leadingBlank = concat(blankChars, blankChars, 5)

const plainStdout = concat(
  ['a', 'z', 'A', '0', '-', '[', '"', '.'],
  ['a', 'z', 'A', 'Z', '0', '9', '-', '_', ' ', '.', ':', '[', '"'],
  20,
)

const malformedJson = Arbitrary.schema(
  S.Literals([
    '{"decision":',
    '{',
    '{ "decision": "block"',
    '{not json at all}',
    '{}}',
  ]),
)

const nonStandardExit = Arbitrary.filter(
  Arbitrary.schema(S.Int.check(S.isBetween({ minimum: -5, maximum: 255 }))),
  (code) => code !== 0 && code !== 2,
)

const stderrText = concat(['x', 'y', '!'], ['x', 'y', ' ', '!'], 9)

const anyStdout = Arbitrary.flatMap(
  Arbitrary.schema(S.Literals(['blank', 'plain', 'malformed'])),
  (kind) =>
    Match.value(kind).pipe(
      Match.when('blank', () => blankStdout),
      Match.when('plain', () => plainStdout),
      Match.when('malformed', () => malformedJson),
      Match.exhaustive,
    ),
)

const blankOrPlainStdout = Arbitrary.flatMap(
  Arbitrary.schema(S.Literals(['blank', 'plain'])),
  (kind) =>
    Match.value(kind).pipe(
      Match.when('blank', () => blankStdout),
      Match.when('plain', () => plainStdout),
      Match.exhaustive,
    ),
)

const commandOf = (result: { readonly code: number; readonly stdout: string; readonly stderr: string }, ev: string) =>
  new InterpretHookCommand({ result, event: ev, parsed: parsedOf(result.stdout) })

const escapeKnownDecision = (s: string): string => {
  if (s === 'deny' || s === 'block') {
    return `${s}!`
  }
  return s
}

const decisionText = Arbitrary.flatMap(
  Arbitrary.schema(S.Literals(['known', 'other'])),
  (kind) =>
    Match.value(kind).pipe(
      Match.when('known', () => Arbitrary.schema(S.Literals(['deny', 'block']))),
      Match.when('other', () => Arbitrary.map(Arbitrary.schema(S.String), escapeKnownDecision)),
      Match.exhaustive,
    ),
)

describe('interpretHookResult (PBT)', () => {
  it.prop('∀stdout_Exit0AndBlankStdout_→Allow', [blankStdout, event], ([stdout, ev]) => {
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Allow', () => true),
      Match.orElse(() => false),
    )
  })

  it.prop('∀stdout_Exit0AndPlainTextStdout_→Allow', [plainStdout, event], ([stdout, ev]) => {
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Allow', () => true),
      Match.orElse(() => false),
    )
  })

  it.prop('∀stdout_Exit0AndMalformedDecisionJson_→VerdictError', [malformedJson, event], ([stdout, ev]) => {
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isFailure(verdict) && verdict.failure.error.raw === stdout
  })

  it.prop('∀stderr_Exit2_→BlockCarryingStderr', [stderrText, event], ([stderr, ev]) => {
    const verdict = interpretHookResult(commandOf({ code: 2, stdout: '', stderr }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === stderr.trim()),
      Match.orElse(() => false),
    )
  })

  it.prop('∀stdout_Exit2IgnoresStdout_→Block', [anyStdout, event], ([
    stdout,
    ev,
  ]) => {
    const verdict = interpretHookResult(commandOf({ code: 2, stdout, stderr: 'denied' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === 'denied'),
      Match.orElse(() => false),
    )
  })

  it.prop('∀reason_Exit0AndDenyDecision_→Block', [stderrText, event], ([reason, ev]) => {
    const stdout = JSON.stringify({
      hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: reason },
    })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === reason),
      Match.orElse(() => false),
    )
  })

  it.prop('∀code_NonStandardExitWithStderr_→Warning', [nonStandardExit, stderrText, event], ([
    code,
    stderr,
    ev,
  ]) => {
    const verdict = interpretHookResult(commandOf({ code, stdout: '', stderr }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Warning', (warning) => warning.message === stderr.trim()),
      Match.orElse(() => false),
    )
  })

  it.prop('∀code_NonStandardExitWithoutStderr_→Allow', [nonStandardExit, blankStdout, event], ([code, stderr, ev]) => {
    const verdict = interpretHookResult(commandOf({ code, stdout: '', stderr }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Allow', () => true),
      Match.orElse(() => false),
    )
  })

  it.prop('∀value_Exit0AndUpdatedInput_→AllowCarriesUpdatedInput', [stderrText, event], ([value, ev]) => {
    const stdout = JSON.stringify({ hookSpecificOutput: { updatedInput: { tool_input: { content: value } } } })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag(
        'Allow',
        (allow) => JSON.stringify(allow.updatedInput) === JSON.stringify({ tool_input: { content: value } }),
      ),
      Match.orElse(() => false),
    )
  })

  // Both verdict branches must fire every run: the constantFrom arm pins the
  // recognized decisions, the mapped arm fuzzes the rest without colliding
  // into them (a filtered arbitrary would mostly discard its samples).
  it.prop('∀decision_Exit0DecisionJsonWithoutHookOutput_→VerdictFromDecisionAlone', [
    decisionText,
    event,
  ], ([decision, ev]) => {
    const stdout = JSON.stringify({ decision })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    if (decision === 'deny' || decision === 'block') {
      return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
        Match.tag('Block', (block) => block.reason === `Blocked by ${ev} hook`),
        Match.orElse(() => false),
      )
    }
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Allow', (allow) => allow.updatedInput === undefined),
      Match.orElse(() => false),
    )
  })

  it.prop('∀code_NonStandardExitIgnoresStdoutJson_→AllowWithoutUpdatedInput', [
    nonStandardExit,
    stderrText,
    event,
  ], ([code, value, ev]) => {
    const stdout = JSON.stringify({ hookSpecificOutput: { updatedInput: { tool_input: { content: value } } } })
    const verdict = interpretHookResult(commandOf({ code, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Allow', (allow) => allow.updatedInput === undefined),
      Match.orElse(() => false),
    )
  })

  it.prop('∀value_Exit0DenyWithUpdatedInput_→BlockNotAllow', [stderrText, event], ([value, ev]) => {
    const stdout = JSON.stringify({
      hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: value, updatedInput: { a: '1' } },
    })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', () => true),
      Match.orElse(() => false),
    )
  })

  it.prop('∀prefix_Exit0AndDecisionJsonBehindBlankSpace_→Block', [leadingBlank, stderrText, event], ([
    prefix,
    reason,
    ev,
  ]) => {
    const stdout = prefix + JSON.stringify({
      hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: reason },
    })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === reason),
      Match.orElse(() => false),
    )
  })

  it.prop('∀reason_Exit0AndTopLevelBlockDecision_→Block', [stderrText, event], ([reason, ev]) => {
    const stdout = JSON.stringify({ decision: 'block', reason })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === reason),
      Match.orElse(() => false),
    )
  })

  it.prop('∀event_Exit0AndDenyWithoutReason_→BlockNamingTheEvent', [event], ([ev]) => {
    const stdout = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'deny' } })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === `Blocked by ${ev} hook`),
      Match.orElse(() => false),
    )
  })

  it.prop('∀event_Exit0AndTopLevelBlockWithoutReason_→BlockNamingTheEvent', [event], ([ev]) => {
    const stdout = JSON.stringify({ decision: 'block' })
    const verdict = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
    return Result.isSuccess(verdict) && Match.value(verdict.success).pipe(
      Match.tag('Block', (block) => block.reason === `Blocked by ${ev} hook`),
      Match.orElse(() => false),
    )
  })
})

describe('interpretHookResult channels (PBT)', () => {
  it.prop(
    '∀cs_Verdict_→SuccessCarriesExitContext',
    [nonStandardExit, blankOrPlainStdout, event],
    ([code, stdout, ev]) => {
      const result = interpretHookResult(commandOf({ code, stdout, stderr: '' }, ev))
      return Result.isSuccess(result) && result.success.code === code && result.success.stdout === stdout
    },
  )

  it.prop(
    '∀s_MalformedDecide_→FailureCarriesErrorAndContext',
    [malformedJson, event],
    ([stdout, ev]) => {
      const result = interpretHookResult(commandOf({ code: 0, stdout, stderr: '' }, ev))
      return Result.isFailure(result) && result.failure.error.raw === stdout &&
        result.failure.code === 0 && result.failure.stdout === stdout
    },
  )
})

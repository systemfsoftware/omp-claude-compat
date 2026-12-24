import type { InputEvent } from '@oh-my-pi/pi-coding-agent'
import { Effect, Schema as S, SchemaGetter } from 'effect'

export const ParsedHookOutputSchema = S.Struct({
  decision: S.optionalKey(S.String),
  reason: S.optionalKey(S.String),
  hookSpecificOutput: S.optionalKey(
    S.Struct({
      permissionDecision: S.optionalKey(S.String),
      permissionDecisionReason: S.optionalKey(S.String),
      updatedInput: S.optionalKey(S.Record(S.String, S.Json)),
      additionalContext: S.optionalKey(S.String),
    }),
  ),
})
export type ParsedHookOutput = S.Schema.Type<typeof ParsedHookOutputSchema>

export const HookOutputFromStdout = S.String.pipe(
  S.decodeTo(S.toType(ParsedHookOutputSchema), {
    decode: SchemaGetter.transformEffect((stdout) =>
      S.decodeUnknownEffect(S.fromJsonString(S.toType(ParsedHookOutputSchema)))(stdout).pipe(
        Effect.mapError((err) => {
          if (S.isSchemaError(err)) {
            return err.issue
          } else {
            return err
          }
        }),
      )
    ),
    encode: SchemaGetter.transformEffect((parsed: ParsedHookOutput) => Effect.succeed(JSON.stringify(parsed))),
  }),
)

export const HookResult = S.Struct({ code: S.Number, stdout: S.String, stderr: S.String })
export type HookResult = S.Schema.Type<typeof HookResult>

export interface HookSession {
  readonly cwd: string
  readonly homeDir: string
  readonly sessionManager: { readonly getSessionId: () => string }
  readonly ui: { readonly notify: (message: string, type?: 'info' | 'warning' | 'error') => void }
}

export interface HookToolCall {
  readonly toolName: string
  readonly toolCallId: string

  readonly input: object
}

export interface HookToolResult extends HookToolCall {
  readonly content: unknown
  readonly isError?: boolean | undefined
}

export interface HookPrompt {
  readonly text: string
  readonly source: InputEvent['source']
  readonly images?: InputEvent['images']
}

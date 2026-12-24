import { parse, stringify } from '@std/toml'
import { Effect, Schema, SchemaGetter, SchemaIssue } from 'effect'

const PolicyKey = Schema.String.pipe(Schema.check(Schema.isPattern(/^(?!__proto__$)[\s\S]*$/)))

export const Policy = Schema.Record(
  PolicyKey,
  Schema.Array(Schema.String),
).pipe(
  Schema.brand('Policy'),
)
export type Policy = Schema.Schema.Type<typeof Policy>

const toTomlParseMessage = (e: unknown): string => {
  if (e instanceof Error) {
    return `TOML parse error: ${e.message}`
  }
  return 'TOML parse error'
}

const TOML_PARSE_ERROR = (e: unknown): SchemaIssue.Issue =>
  new SchemaIssue.InvalidValue({
    message: toTomlParseMessage(e),
  })

export const PolicyFromToml: Schema.Codec<Policy, string> = Schema.String.pipe(
  Schema.decodeTo(Schema.toType(Policy), {
    decode: SchemaGetter.transformEffect((raw) =>
      Effect.try({
        try: () => parse(raw),
        catch: TOML_PARSE_ERROR,
      }).pipe(
        Effect.flatMap((parsed) => Schema.decodeUnknownEffect(Policy)(parsed)),
        Effect.mapError((err) => {
          if (Schema.isSchemaError(err)) {
            return err.issue
          }
          return err
        }),
      )
    ),
    encode: SchemaGetter.transform((policy: Policy) => stringify(policy)),
  }),
)

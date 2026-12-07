import type { HttpContext } from '@hazejs/core'
import type { z } from 'zod'

export function input<S extends z.ZodType>(ctx: HttpContext, target: 'params' | 'query' | 'body', _schema: S): z.output<S> {
  return (ctx.validated as Record<string, unknown>)[target] as z.output<S>
}

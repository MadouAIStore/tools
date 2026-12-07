import type { Route } from '@hazejs/core'
import type { z } from 'zod'

import { throttleRule } from '../../middleware/rate-limit.ts'
import { wireSchema } from './openapi.ts'

export interface EndpointOptions {
  summary: string
  description?: string
  public?: boolean
  params?: z.ZodType
  query?: z.ZodType
  body?: z.ZodType
  response?: z.ZodType
  rateLimit?: { max: number; timeWindow: string }
}

/** Public-only endpoint wrapper for the standalone tools service. */
export function endpoints(tag: string) {
  return (route: Route, options: EndpointOptions): Route => {
    const { summary, description, params, query, body, response, rateLimit } = options
    const schemas = Object.fromEntries(Object.entries({ params, query, body }).filter(([, schema]) => schema))
    if (Object.keys(schemas).length) route.validate(schemas)
    return route
      .doc({
        summary,
        tags: [tag],
        ...(description ? { description } : {}),
        ...(response ? { response: wireSchema(response) } : {}),
        security: [],
        extensions: rateLimit ? { 'x-rate-limit': rateLimit } : {},
      })
      .meta({ summary, ...(response ? { response } : {}) })
      .middleware(...(rateLimit ? [throttleRule(rateLimit)] : []), 'vo')
  }
}

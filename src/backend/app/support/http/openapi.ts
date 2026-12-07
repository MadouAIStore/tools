import type { OpenAPIConfig } from '@hazejs/core'
import { z } from 'zod'

/** 接口文档：由路由的 Zod schema 生成 OpenAPI，/docs 查看与调试，/docs/openapi.json 为原始文档 */
export const openApiConfig: OpenAPIConfig = {
  enabled: true,
  path: '/docs/openapi.json',
  docsPath: '/docs',
  ui: 'scalar',
  envelope: false,
  info: {
    title: 'Pay Card API',
    description: '商城前台（/api/shop）与支付回调（/api/pay）公开；后台接口（/api/admin）需要 `Authorization: Bearer <token>`',
    version: '1.0.0',
  },
  securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  include: route => route.path.startsWith('/api/'),
}

/**
 * 返回值的文档 schema：接口返回的是 schema 编码后的值（Date 编码为 ISO 字符串），
 * 文档描述编码后的样子，即 Zod 的 input 一侧
 */
export function wireSchema(schema: z.ZodType) {
  const json = (): Record<string, unknown> => z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' })
  return {
    '~standard': {
      version: 1 as const,
      vendor: 'zod',
      validate: (value: unknown) => ({ value }),
      jsonSchema: { input: json, output: json },
    },
  }
}

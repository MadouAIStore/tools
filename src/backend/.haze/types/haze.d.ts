// 由 hazejs 自动生成（haze dev / haze typegen），请勿手动修改
import type { ConfigValue } from '@hazejs/core'
import type { SchemaInput } from '@hazejs/core/client'

declare module '@hazejs/core' {
  interface GeneratedConfig {
    "app": ConfigValue<typeof import("../../config/app.ts").default>
    "cors": ConfigValue<typeof import("../../config/cors.ts").default>
    "database": ConfigValue<typeof import("../../config/database.ts").default>
    "health": ConfigValue<typeof import("../../config/health.ts").default>
    "logger": ConfigValue<typeof import("../../config/logger.ts").default>
    "middleware": ConfigValue<typeof import("../../config/middleware.ts").default>
    "openapi": ConfigValue<typeof import("../../config/openapi.ts").default>
    "schedule": ConfigValue<typeof import("../../config/schedule.ts").default>
    "secureHeaders": ConfigValue<typeof import("../../config/secureHeaders.ts").default>
    "throttle": ConfigValue<typeof import("../../config/throttle.ts").default>
  }

  interface RouteNames {

  }

  interface GeneratedPolicies {

  }
}

declare module '@hazejs/core/client' {
  interface GeneratedRoutes {

  }
}

export {}

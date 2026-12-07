import { inject } from '@hazejs/core'

import { AppEnv } from '~/app/support/container.ts'

/** Mail transport settings are read-only in the standalone API. Configure them with MAIL_CONFIG_JSON. */
export class MailConfigRepository {
  private readonly env = inject(AppEnv)

  async read(): Promise<unknown> {
    try {
      return JSON.parse(this.env.MAIL_CONFIG_JSON)
    } catch {
      return {}
    }
  }
}

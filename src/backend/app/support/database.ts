import { AsyncLocalStorage } from 'node:async_hooks'

import { inject } from '@hazejs/core'
import type { ConnectionConfig, DatabaseConfig } from '@hazejs/orm'
import { DatabaseManager, Db } from '@hazejs/orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'

import { isMemoryDatabase } from './env.ts'
import type { Env } from './env.ts'

/** 数据库（或事务）：连接、事务与迁移由 @hazejs/orm 管理，事务对象也是它的子类型 */
export type Database = PgDatabase<PgQueryResultHKT>

/**
 * 连接配置（连接名 main）：DATABASE_URL 为 memory:// 时用进程内的 PGlite，否则用 node-postgres 连接池。
 * 列名由字段名生成（createdAt → created_at，与 drizzle.config.ts 的 casing 一致）
 */
export function databaseConfig(env: Env, override: Partial<ConnectionConfig> = {}): DatabaseConfig {
  return {
    default: 'main',
    connections: {
      main: {
        ...(isMemoryDatabase(env.DATABASE_URL)
          ? { driver: 'pglite' as const, url: env.DATABASE_URL }
          : { driver: 'node-postgres' as const, url: env.DATABASE_URL, pool: env.DATABASE_POOL_MAX }),
        casing: 'snake_case',
        timezone: env.APP_TIMEZONE,
        ...override,
      },
    },
  }
}

/**
 * 事务管理：run() 中的代码（包括它调用的所有 Repository）都在同一个事务里执行，当前事务由 @hazejs/orm
 * 保存在 AsyncLocalStorage 中。已在事务中时加入当前事务（不嵌套）。
 * 始终使用本应用的 DatabaseManager：测试中同一进程有多个应用实例时不会用到别的应用的连接
 */
export class TransactionManager {
  private readonly manager = inject(DatabaseManager)

  /** 当前的数据库：在事务中时是事务对象，否则是连接池 */
  get db(): Database {
    return Db.withManager(this.manager, () => Db.drizzleSync() as Database)
  }

  async run<T>(action: () => Promise<T>): Promise<T> {
    if (Db.withManager(this.manager, () => Db.inTransaction())) return Db.withManager(this.manager, action)
    const callbacks: (() => unknown)[] = []
    const result = await commitHooks.run(callbacks, () => Db.withManager(this.manager, () => Db.transaction(() => action())))
    // 已提交：在事务之外执行（这里的异步上下文里没有事务），出错不影响调用方
    for (const callback of callbacks) {
      Promise.resolve()
        .then(callback)
        .catch(() => {})
    }
    return result
  }

  /**
   * 事务提交之后执行（如发通知：写进发件箱的记录提交了才发送，回滚了就不发）。不在事务中时立即执行。
   * 回调自己处理错误；它在事务之外执行，可以照常访问数据库
   */
  afterCommit(callback: () => unknown): void {
    const pending = commitHooks.getStore()
    if (pending && Db.withManager(this.manager, () => Db.inTransaction())) pending.push(callback)
    else
      Promise.resolve()
        .then(callback)
        .catch(() => {})
  }
}

/** 当前事务提交后要执行的回调（run 开启事务时建立） */
const commitHooks = new AsyncLocalStorage<(() => unknown)[]>()

/** 数据访问层的基类：通过 this.db 访问数据库（自动加入当前事务），只写查询、不写业务规则 */
export abstract class Repository {
  private readonly transactions = inject(TransactionManager)

  protected get db(): Database {
    return this.transactions.db
  }
}

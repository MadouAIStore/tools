# 独立后端

这是一个可独立运行的 HazeJS 服务，宿主层、环境变量解析、数据库连接、迁移、异常处理、限流和调度器都包含在本目录中。默认使用 `memory://` 数据库，生产环境建议设置 PostgreSQL 的 `DATABASE_URL`。

```bash
pnpm install
pnpm dev
pnpm build
pnpm start
```

默认监听 `16556`，健康检查为 `GET /health/live`。工具接口位于 `/api/shop/tools`，路由清单可用 `pnpm routes` 查看。AI 额度重置同步任务由 Haze 调度器每分钟执行一次。

邮件取件模块还需要 `imapflow`、`socks`、`sanitize-html` 与 Microsoft OAuth 的运行时依赖。Gmail 代理配置可通过 `MAIL_CONFIG_JSON` 提供 JSON。部署参数见 `.env.example`。

`ToolsController` 只保留 AI 额度重置、Outlook 取件、Gmail 取件三个接口。Claude IP 风险检测的 controller、relay service、DTO 和路由已排除。

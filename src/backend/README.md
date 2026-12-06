# Backend tool modules

这些文件是 HazeJS 模块，接入宿主应用时需要提供原站点的 `app/support` 容器、异常、HTTP 输入解析和数据库实现。邮箱模块还需要 `imapflow`、`socks`、`sanitize-html` 与 Microsoft OAuth 所需的运行时依赖。

`ToolsController` 和 `route/tools.ts` 只保留 AI 额度重置、Outlook 取件、Gmail 取件三个接口。Claude IP 风险检测的 controller、relay service、DTO 和路由已排除。

# MadouAI Tools

MadouAI 公开工具页的源码提取版。此仓库包含线上 `/tools` 页面中的四项工具：

- **AI 额度重置** `/tools/ai-reset`：读取公开公告，按 Codex、Claude Code、Gemini 筛选并展示重置历史。
- **2FA 验证码** `/tools/2fa`：浏览器本地生成 TOTP/HOTP，支持 Base32、`otpauth://`、SHA-1/SHA-256/SHA-512、6/7/8 位与自定义周期。
- **Outlook 取件** `/tools/outlook`：使用 Client ID 与 refresh token 读取收件箱和垃圾邮件。
- **Gmail 取件** `/tools/gmail`：使用应用专用密码经 IMAP 读取收件箱和垃圾邮件。

Claude IP 风险检测及其专用前端、后端接口、组件和文案不在仓库中。网站上的“按订单收信”是商店服务入口，也不属于本次工具源码范围。

## 目录

`src/web/app` 保存 Nuxt 页面、组件、解析器、TOTP 实现和工具 API 客户端。`src/backend/modules` 保存 Haze 后端的 AI 重置同步、Microsoft OAuth/Graph、Gmail IMAP、邮件解析和工具路由。`src/backend/database` 保存 AI 重置同步所需的迁移与 schema 导出。

代码按站点原有模块边界提取。前端文件使用 Nuxt 自动导入、`@nuxt/icon` 和宿主站点的样式变量，后端文件使用 HazeJS、Drizzle ORM 以及原站点的 `app/support` 容器、数据库和 HTTP 层。将这些目录合并到对应的 Nuxt/Haze 应用即可启用完整页面。仓库没有复制商城、支付、账号后台或其他站点业务代码。

## API 契约

所有需要后端的前端请求都以 `/api` 为代理前缀，后端路由为：

- `GET /shop/tools/ai-resets`
- `POST /shop/tools/outlook`，请求体 `{ email, clientId, refreshToken, boxes, top }`
- `POST /shop/tools/gmail`，请求体 `{ email, appPassword, boxes, top }`

2FA 完全在浏览器内计算，密钥不会发送到后端。邮件取件接口只接收完成取件所需的授权信息，响应设置 `cache-control: no-store`。Outlook 可能返回轮换后的 refresh token，前端只在当前页面内存中复用。

## AI 额度重置同步

后台调度器每分钟执行一次同步。默认通过 `airesetalert.com` 的公开索引和 X oEmbed 获取公告。配置 `MADOU_RESET_X_BEARER` 后可改用官方 X timeline。生产部署需要按原应用接入 PostgreSQL/Drizzle 迁移，并为同步任务配置外部网络访问。

## 运行检查

本仓库提供不依赖外部服务的排除项检查：

```bash
npm run check:exclusions
```

该检查确认 Claude IP 风险检测的页面、路由、私有 relay 实现和相关入口没有被提交。

## 来源与版本

源码提取自 MadouAI 站点仓库 `origin/main` 的线上对应版本，提取时保留了工具的前端交互、邮件安全处理、AI 重置事件合并逻辑和后端 API 契约。站点的其他业务代码没有复制到这里。

## 令牌与部署安全

GitHub 访问令牌只用于仓库认证，不属于源码配置，也没有提交到仓库。部署邮箱取件后端时，请通过环境变量或密钥管理器提供 Microsoft、Gmail 和代理配置，不要把 refresh token、应用专用密码或其他授权信息写入前端构建产物。

前端独立构建：

```bash
cd src/web
pnpm install
pnpm build
```

## 独立安装、启动与部署

仓库现在包含 `src/web` 与 `src/backend` 两个 workspace。首次安装依赖并启动开发服务：

```bash
corepack enable
pnpm install
pnpm dev
```

前端默认监听 `3000`，后端默认监听 `16556`。前端 API 地址可通过 `NUXT_PUBLIC_API_BASE` 指定，默认是同源 `/api`。

生产构建与启动：

```bash
pnpm build
pnpm start
```

Docker Compose 会启动 PostgreSQL、Haze 后端和 Nuxt 前端：

```bash
cp deploy/.env.example deploy/.env
# 编辑 deploy/.env，至少替换 POSTGRES_PASSWORD 和 JWT_SECRET
docker compose --env-file deploy/.env -f deploy/docker-compose.yml up --build -d
```

Compose 通过 `AUTO_MIGRATE=true` 在后端启动时执行数据库迁移，并将数据库和后端存储挂载为持久卷。`src/backend/Dockerfile` 依赖 Haze 构建产出的 `dist/index.mjs`，后端宿主层和数据库入口由后端包提供。

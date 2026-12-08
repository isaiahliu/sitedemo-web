# sitedemo-web · 前端（Cloudflare Workers / Static Assets）

采购单演示项目的前端：**Vite + React 19 + TypeScript**，纯静态产物，部署到 Cloudflare Pages。
数据层直接调用 Supabase（PostgREST / Auth），没有自建 BFF —— 权限边界由数据库的 RLS 决定。

## 技术选型

| 关注点 | 选择 | 理由 |
| --- | --- | --- |
| 构建 | Vite 8 | Cloudflare 推荐的静态站点构建器，产物就是 `dist/` |
| 框架 | React 19 + TypeScript（strict） | 生态最稳，类型能把数据库结构一路带进组件 |
| 路由 | React Router 7（`createBrowserRouter`） | 声明式 + 路由守卫，SPA 靠 `_redirects` 兜底 |
| 数据 | TanStack Query 5 | 缓存、失效、分页、loading/error 状态一次解决 |
| 鉴权 | `@supabase/supabase-js` | 浏览器端只用 publishable/anon key，权限交给 RLS |
| 样式 | 一份原生 CSS（设计变量 + 少量工具类） | 没有构建期依赖，样式体积 ~3KB gzip |

## 目录

```
sitedemo-web/
├─ public/
│  ├─ _redirects          # SPA 兜底：/* -> /index.html 200
│  ├─ _headers            # 安全响应头 + 静态资源长缓存
│  └─ favicon.svg
├─ src/
│  ├─ main.tsx            # 入口；缺环境变量时渲染配置引导页而不是白屏
│  ├─ App.tsx             # QueryClient + AuthProvider + 路由表
│  ├─ styles.css
│  ├─ components/
│  │  ├─ AppShell.tsx     # 顶栏 / 内容区 / 页脚
│  │  └─ ui.tsx           # Button / TextField / Alert / EmptyState…
│  ├─ features/auth/      # AuthProvider（会话恢复 + 订阅）、登录注册页
│  ├─ features/purchase-orders/
│  │  ├─ api.ts           # PostgREST 查询 + RPC 写操作
│  │  ├─ queries.ts       # TanStack Query hooks
│  │  ├─ types.ts         # 状态机、文案、表单类型
│  │  └─ *Page.tsx        # 列表页、编辑器（新建/编辑共用）
│  ├─ lib/                # supabase 客户端、错误翻译、格式化、hooks
│  └─ types/database.ts   # 与迁移对齐的数据库类型
├─ wrangler.jsonc         # Pages 项目配置（pages_build_output_dir）
└─ .env.example
```

## 环境变量

只有两个，都必须是**公开**的：

```bash
VITE_SUPABASE_URL="https://<project-ref>.supabase.co"      # 本地：http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."          # 新式 key
# 或者旧式 VITE_SUPABASE_ANON_KEY="eyJhbGciOi..."
```

> Vite 会把 `VITE_*` 变量**内联进浏览器产物**，所以这里绝不能放 `service_role` 或数据库密码。
> 需要特权逻辑时，写成一个 `security definer` 的数据库函数或 Edge Function，而不是把密钥塞进前端。

## 本地开发

```bash
cd sitedemo-web
npm install
cp .env.example .env.local     # 填上面两个值
npm run dev                    # http://localhost:5173
```

先把后端跑起来（在 `sitedemo-supabase` 仓库里 `npm run db:start && npm run db:reset`），
然后用 seed 提供的账号登录：`demo@sitedemo.dev` / `demo1234!`。

其它命令：

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发服务器（strictPort 5173） |
| `npm run typecheck` | `tsc -b`，strict + noUnusedLocals |
| `npm run build` | 类型检查 + 生产构建到 `dist/` |
| `npm run preview` | 本地预览生产产物（4173） |
| `npm run deploy` | `wrangler pages deploy dist`（需要先 `npx wrangler login`） |

## 认证流程

1. 启动时 `getSession()` 从 localStorage 恢复会话（refresh token），同时订阅 `onAuthStateChange`
   覆盖登录、登出、token 刷新、跨标签页同步。
2. `RequireAuth` 守卫：加载中显示 loader，没有会话则 `<Navigate to="/login" state={{ from }}/>`，
   登录成功后回到原地址。
3. 注册使用 `signUp({ options: { emailRedirectTo } })`；开启邮箱确认时不会立刻返回 session，
   页面会提示「去邮箱确认」。Supabase 默认会给 `<project>.supabase.co` 发确认信，
   本地开发时邮件进 Mailpit（`http://127.0.0.1:54324`）。
4. 登出后调用 `queryClient.clear()`，避免下一个账号看到上一个账号的缓存。

> `onAuthStateChange` 的回调里**不要**再 `await supabase.xxx()`，SDK 内部用锁串行化，
> 在回调里发起新调用会死锁。本项目只做同步的 `setSession`。

## 数据访问约定

* **读**：`supabase.from(...).select(...)` —— PostgREST 直接生成 SQL，RLS 自动追加过滤条件。
  列表页用 `{ count: 'exact' }` + `.range()` 做服务端分页，搜索走 `or=(po_number.ilike...,supplier.ilike...)`。
* **写**：一律走 `save_purchase_order` / `purchase_order_stats` 两个 RPC，头和明细在一个事务里落库；
  状态流转是一次普通 `update`，由数据库触发器校验合法性。
* **空结果 vs 无权限**：RLS 过滤掉的行不会报错，只会「影响 0 行」。所以删除/改状态都带
  `.select('id')` 检查影响行数，没改到就抛错，避免 UI 假装成功。
* **错误文案**：`lib/errors.ts` 把 PostgREST/GoTrue 的英文原文翻译成用户能看懂的话，
  未知错误原样展示，方便排查。

## 部署到 Cloudflare（Workers + Static Assets）

> 2026 现状：Cloudflare 把新项目入口放在 Workers（Pages 文档首句即
> “For new static sites and full-stack applications, start with Cloudflare Workers”）。
> 本仓库默认按 **Workers 项目**配置：`wrangler.jsonc` 用 `assets.directory` 指向 `dist`，
> 部署命令就是默认的 `npx wrangler deploy`。想用 Pages 也可以，见本节末尾。

### 方式 A：Git 集成（Workers Builds）

1. 仓库推到 GitHub，Dashboard → Workers & Pages → Create → **Workers** → 选中仓库。
2. Build 配置：
   * Build command: `npm run build`
   * Deploy command: `npx wrangler deploy`（默认值，保持不动）
   * Root directory: 留空（仓库根目录就是工程）
3. Settings → Build → **Variables and Secrets** 添加 `VITE_SUPABASE_URL`、
   `VITE_SUPABASE_PUBLISHABLE_KEY`。这些是**构建期**变量（Vite 会把它们内联进产物），
   Production 与 Preview 两套都要配。
4. 每次 push 触发构建，站点发布到 `sitedemo-web.<account>.workers.dev`；
   自定义域名在 Settings → Domains & Routes 里绑定。

### 方式 B：命令行

```bash
npx wrangler login
npm run deploy        # = npm run build && npx wrangler deploy
```

### 关键配置

```jsonc
// wrangler.jsonc
{
  "name": "sitedemo-web",
  "compatibility_date": "2026-12-08",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```

* `assets.directory` 指向 `vite build` 的产物，`wrangler deploy` 会把它当作静态资源上传；
* `not_found_handling: "single-page-application"` 就是 SPA 兜底：没有匹配到资源时返回
  `index.html`，刷新 `/orders/<uuid>` 不会 404；
* **不要写 `pages_build_output_dir`**：那是 Pages 的字段，配合 `wrangler deploy` 使用会报
  `Missing entry-point to Worker script or to assets directory`（就是你之前遇到的那个错）。

### 部署相关的细节

* **响应头**：`public/_headers` 随构建进 `dist/_headers`，Workers 会解析它
  （`/assets/*` 长缓存 + immutable）。
* **没有 `_redirects`**：Workers 下 redirects/代理规则总是生效，`/* /index.html 200`
  会把 `/assets/*.js` 也重写掉，所以 SPA 兜底交给 `not_found_handling`。
* **构建镜像**：`.node-version` 固定 Node 22，与 Workers Builds 默认版本一致。
* **回滚**：Workers 的 Versions 里可以直接回滚到上一个版本，行为类似 Pages 的部署回滚。
* **不要在这里加 SSR**：需要服务端逻辑时优先写 Supabase Edge Function，保持
  “静态前端 + 托管数据库”的简单结构。

### 如果你确实想用 Pages

恢复 `public/_redirects`（内容 `/*  /index.html  200`），把 `wrangler.jsonc` 换成
`{ "name": "sitedemo-web", "pages_build_output_dir": "./dist" }`，再新建一个 **Pages** 项目：
Build command `npm run build`、Build output directory `dist`、**Deploy command 留空**。
每一步的取舍与踩坑记录见 [docs/cloudflare-deploy.md](docs/cloudflare-deploy.md)。

## 类型来自数据库

`src/types/database.ts` 是 `supabase gen types` 的产物格式，和后端 `supabase/migrations` 一一对应。
数据库结构变化后，在后端仓库执行：

```bash
cd ../sitedemo-supabase && npm run gen:types:web
```

它会生成类型并覆盖 `src/types/database.ts`，随后 `npm run typecheck` 会把所有受影响的调用点标红。

## 常见问题

**打开是白屏 / 一直提示未配置？** 说明 `VITE_SUPABASE_URL` 或 key 没注入。Vite 只在
**启动时**读取 `.env*`，改完要重启 `npm run dev`；Pages 上则要重新部署。

**登录成功但列表为空？** 这是 RLS 在正常工作：只能看到 `created_by = auth.uid()` 的单据。
本地 `db reset` 会用 seed 造出 `demo@sitedemo.dev` 和 4 张示例单；
**云端默认没有这个账号**（seed 不会随 `db push` 上线），需要按
[../sitedemo-supabase/docs/deploy.md](https://github.com/isaiahliu/sitedemo-supabase/blob/main/docs/deploy.md) 的“演示账号与示例数据”手动建一次。

**跨域错误？** Supabase 默认允许浏览器直连（CORS 由 PostgREST 处理）。如果用了自定义域名，
检查请求是否被浏览器插件或企业代理拦截。

**构建成功但部署失败：`Missing entry-point to Worker script or to assets directory`？**
说明项目是 **Workers**（部署命令 `npx wrangler deploy`）而 `wrangler.jsonc` 写的是 Pages 配置。
把配置换成 `assets.directory`（见“关键配置”），或按“如果你确实想用 Pages”改回去。
排查全过程见 [docs/cloudflare-deploy.md](docs/cloudflare-deploy.md)。

**邮箱确认链接点开后没登录？** 确认链接的 `redirect_to` 必须在 Supabase Auth → URL Configuration
的白名单里，否则会被回退到 Site URL。

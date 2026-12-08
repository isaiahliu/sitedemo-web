# Cloudflare 部署失败排查（sitedemo-web）

> 对应日志：`docs/sitedemo-web.production.7b16bd6d-….build.log`（构建产物与命令都在日志里）

## 一句话结论

**构建没问题，失败的是部署那一步**：Deploy command 填的是 Workers 的 `npx wrangler deploy`，
而仓库里的 `wrangler.jsonc` 是 Pages 配置（`pages_build_output_dir`），两者对不上。

## 日志逐段解读

| 行号 | 内容 | 说明 |
| --- | --- | --- |
| 16–36 | `Executing user build command: npm run build` → `Success: Build command completed` | 依赖装好了（39 个包），`tsc -b && vite build` 通过，`dist/` 五个产物齐全 |
| 37 | `Executing user deploy command: npx wrangler deploy` | 失败点 |
| 43 | `[WARNING] It seems that you have run \`wrangler deploy\` on a Pages project` | wrangler 读到 `pages_build_output_dir` 后给出的提示 |
| 51 | `[ERROR] Missing entry-point to Worker script or to assets directory` | `wrangler deploy` 只认 `main` / `assets.directory`，不认识 `pages_build_output_dir` |

换句话说：静态文件已经生成好了，只是这条部署命令既没有 Worker 入口、也没有 assets 目录配置，
于是直接退出。

## 先确认你建的是哪种项目

| | Pages 项目 | Workers 项目 |
| --- | --- | --- |
| 访问域名 | `<project>.pages.dev` | `<project>.<account>.workers.dev` |
| Dashboard 位置 | Workers & Pages → 项目 → 有 “Build output directory” | Workers & Pages → 项目 → 有 “Deploy command”，没有输出目录 |
| 本项目适配 | ✅ 推荐 | ⚠️ 需要改配置 |

---

## 情况 A：这是 Pages 项目（最快能跑通）

### 修复

Dashboard → **Workers & Pages** → `sitedemo-web` → **Settings** → **Build**：

| 字段 | 值 |
| --- | --- |
| Framework preset | Vite（或 None） |
| Build command | `npm run build` |
| Build output directory | `dist` |
| **Deploy command** | **留空 / 删除** `npx wrangler deploy` |
| Root directory | 留空（仓库根目录就是前端工程） |

保存 → 回到 Deployments → **Retry deployment**。Pages 会在构建成功后自己把 `dist` 发布出去。

> 为什么留空：Pages 的连接式部署（Git integration）本身就是“构建 + 发布”两步，
> 发布动作由平台完成；再塞一条 `wrangler deploy` 不但多余，还会因为读不到 Worker 入口而失败。

### 为什么 `Root directory` 要留空

这个仓库（`isaiahliu/sitedemo-web`）的根目录就是前端工程：`package.json`、`vite.config.ts`、
`public/` 都在根上。如果这里填了 `sitedemo-web`，Cloudflare 会去找 `sitedemo-web/sitedemo-web`，
构建会立刻失败在 `npm clean-install`（而你的日志里这一步是成功的，所以目前这项是对的，不用改）。

---

## 情况 B：这是 Workers 项目（如果你当时选的是 “Worker” 而不是 “Pages”）

那就保留 `npx wrangler deploy`，但要让它知道静态资源在哪。把 `wrangler.jsonc` 改成 Workers
静态资源（Static Assets）的写法：

```jsonc
{
  "name": "sitedemo-web",
  "compatibility_date": "2026-12-08",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```

* `assets.directory` 指向 `npm run build` 的产物；
* `not_found_handling: "single-page-application"` 等价于 Pages 的 `_redirects` 兜底，
  刷新 `/orders/xxx` 不会 404（`public/_headers` 在两种模式下都生效）。

改完之后 Build command 仍是 `npm run build`，Deploy command 保持 `npx wrangler deploy`。

> 本项目是纯静态 SPA，两种都能跑；**现有 Pages 项目改一个开关就能上线**，
> 而新建 Workers 项目需要换掉 `wrangler.jsonc`。选哪个见下一节。

---

## Pages 还是 Workers：2026 年的现状

Cloudflare 现在的官方措辞是（Pages 文档首句）：

> For new static sites and full-stack applications, start with **Cloudflare Workers**.

也就是说 **Pages 没有被废弃，但新项目官方引导去 Workers**；旧项目照常可用，功能矩阵里 Pages
那一列基本不再增长。两者的关键差异（官方 compatibility matrix）：

| 能力 | Workers | Pages |
| --- | --- | --- |
| 静态资源免费、不限量 | ✅ | ✅ |
| `_redirects` / `_headers` | ✅ | ✅ |
| Cloudflare Vite 插件（本地跑 Workers 运行时） | ✅ | ❌ |
| 渐进发布（Gradual Deployments） | ✅ | ❌ |
| Workers Logs / Logpush / Tail | ✅ | ❌ |
| Cron Triggers、Containers、Email Workers | ✅ | ❌ |
| Durable Objects / Workflows | ✅ | 🟡 需绕路 |
| 把静态资源挂在子路径 | ✅ | ❌ |
| Early Hints | 🟡 | ✅ |
| 文件式路由（不用框架适配器） | 🟡 | ✅ |

对 sitedemo-web 的判断：

* 纯静态 SPA + Supabase 承担全部后端 → 两边的能力都用不满，**成本、性能、缓存行为一致**；
* 已经建好的 Pages 项目：清空 Deploy command 就能上线，迁移不划算；
* 想跟官方长期路线：把 `wrangler.jsonc` 换成上面的 `assets` 写法，新建一个 Workers 项目即可，
  代码本身零改动（`vite build`、`_redirects`、`_headers` 都继续有效）。

## 部署成功后的自检

1. 打开根路径 → 登录页。若显示 “Supabase is not configured”，说明环境变量没注入（构建期问题，不是部署问题）。
2. 直接刷新 `/orders`、`/orders/<uuid>` → 不应 404（SPA 兜底生效）。
3. DevTools → Network → `/assets/*.js` 响应头含 `cache-control: public, max-age=31536000, immutable`。
4. 登录报 `Failed to fetch` → 检查 Supabase Dashboard → Auth → URL Configuration 是否加了 Pages 域名。

## 附：这次一起修掉的一个构建告警

日志第 22 行：`[warn] \`advancedChunks\` option is deprecated, please use \`codeSplitting\` instead.`
`vite.config.ts` 已改用 Vite 8 的新选项 `build.rolldownOptions.output.codeSplitting`，
拆包结果与之前一致（app / query / supabase / vendor 四个 chunk），这条 warning 不再出现。

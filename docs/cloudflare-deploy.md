# Cloudflare 部署排查（sitedemo-web）

> 对应日志：`docs/../docs/sitedemo-web.production.*.build.log`（工作区 `docs/` 下两份，第二次与第一次同样失败）

## 结论

**你的项目是 Workers 项目，不是 Pages 项目。** `npx wrangler deploy` 这条命令本身没错，
错在仓库里的 `wrangler.jsonc` 写的是 Pages 配置（`pages_build_output_dir`）：
wrangler 按 Workers 的规则去找 `main` 或 `assets.directory`，两个都没有，于是直接退出。

## 从日志判断项目类型

| 行号 | 内容 | 说明 |
| --- | --- | --- |
| 16 | `Executing user build command: npm run build` | 构建成功（39 个包，`tsc -b && vite build` 全过，`dist/` 产物齐全） |
| 36 | `Executing user deploy command: npx wrangler deploy` | **只有 Workers Builds 才有 Deploy command**：默认值就是 `npx wrangler deploy`。Pages 的 Git 集成只有 Build command + Build output directory，没有这一步 |
| 42 | `It seems that you have run \`wrangler deploy\` on a Pages project` | 这句不是平台判断，而是 wrangler **读到 `pages_build_output_dir` 字段**后给的提示 |
| 50 | `[ERROR] Missing entry-point to Worker script or to assets directory` | 真正原因：配置里既没有 `main`，也没有 `assets.directory` |

所以上一次回复里“把 Deploy command 清空”的建议不成立——Workers 项目必须有 deploy command，
那个开关也不存在。抱歉，判断错了产品类型。

## 已经改好的东西

| 文件 | 改动 |
| --- | --- |
| `wrangler.jsonc` | 换成 Workers 静态资源写法：`assets.directory = ./dist` + `not_found_handling = single-page-application`，删掉 `pages_build_output_dir` |
| `public/_redirects` | **删除**。Workers 下 redirects/代理规则“总是生效”（不管资源是否命中），`/* /index.html 200` 会把 `/assets/*.js` 也重写掉，应用直接白屏；SPA 兜底改由 `not_found_handling` 负责 |
| `public/_headers` | 保留。Workers 同样会解析 `_headers`（`/assets/*` 长缓存 + immutable） |
| `package.json` | `npm run deploy` 改为 `npx wrangler deploy` |
| `.gitignore` | 忽略 `.wrangler/` |

本地已经用 wrangler 4.171.1 验证过（`npx wrangler deploy --dry-run`）：

```
✨ Read 10 files from the assets directory ...\dist
Total Upload: 0.37 KiB / gzip: 0.27 KiB
--dry-run: exiting now.
```

不再出现 “Pages project” 警告，也不再报 Missing entry-point。

## 你现在要做的

1. **push 这次提交**（Cloudflare 是按 Git 提交构建的，本地提交不会自动生效）。
2. Dashboard → Workers & Pages → `sitedemo-web` → Settings → Build，确认：
   * Build command: `npm run build`
   * Deploy command: `npx wrangler deploy`（默认值，保持不动）
   * Root directory: 留空
3. 同一个页面的 **Variables and Secrets** 里配置构建期变量：
   `VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY`（Production / Preview 各一套）。
4. Deployments → **Retry deployment**，或 push 触发。
5. 站点地址是 `https://sitedemo-web.<account>.workers.dev`（Pages 才是 `.pages.dev`）。

## Pages 与 Workers 的对照（顺便理清）

| | Pages 项目 | Workers 项目 |
| --- | --- | --- |
| 配置字段 | `pages_build_output_dir` | `main`（Worker 脚本）或 `assets.directory` |
| 部署命令 | `wrangler pages deploy <dir>` | `wrangler deploy` |
| Git 集成的构建项 | Build command + Build output directory（无 deploy command） | Build command + **Deploy command** + Root directory |
| SPA 兜底 | `_redirects` 里的 `/* /index.html 200` | `assets.not_found_handling` 或 `_redirects` 的 proxy 规则 |
| 域名 | `<project>.pages.dev` | `<worker>.<account>.workers.dev` |
| 静态请求计费 | 免费不限量 | 免费不限量（一致） |

## 部署成功后的自检

1. 根路径 → 登录页；若显示 “Supabase is not configured”，说明构建期变量没注入（不是部署问题）。
2. 直接刷新 `/orders`、`/orders/<uuid>` → 不应 404（`not_found_handling` 生效）。
3. DevTools → Network → `/assets/*.js` 响应头含 `cache-control: ... immutable`（`_headers` 生效）。
4. 登录报 `Failed to fetch` → Supabase Dashboard → Auth → URL Configuration 里加上
   `https://sitedemo-web.<account>.workers.dev` 与 `.../orders` 回调。

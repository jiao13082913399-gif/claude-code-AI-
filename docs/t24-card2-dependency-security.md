# T24 · 卡2 ｜ 依赖安全治理报告

> 日期：2026-06-02　执行人：测试工程师 / 验收负责人（AI）
> 目标：处置 `npm audit` 高危漏洞；**production high = 0**；dev high 若残留须说明是否进入生产包/影响上线。
> 基线快照：`audit-before.json`　修复后快照：`audit-after.json`（均在仓库根目录）

---

## 1. 总体结果

| | 总计 | critical | high | moderate | low |
|---|---|---|---|---|---|
| **修复前** (`audit-before.json`) | 37 | 0 | **21** | 13 | 3 |
| **修复后** (`audit-after.json`) | 22 | 0 | **0** | 22 | 0 |

- ✅ **全部 21 个 high 清零**，3 个 low 一并清除。
- ✅ **后端 production 依赖树：`npm audit --omit=dev` = 0 vulnerabilities**（express 已升至 4.22.2）。
- ✅ **production high = 0**（验收主指标达成）。
- 剩余 22 moderate 全部为**前端构建期 / dev-server 工具链**，不进入部署产物运行时（详见第 7/8 节）。

---

## 2. 漏洞来源分组（修复前 21 high）

### 按依赖性质
- **直接依赖（isDirect=true）**：`@dcloudio/uni-app`、`uni-cli-shared`、`uni-components`、`uni-h5`、`uni-mp-weixin`、`vite-plugin-uni`。这些 high 均为**传递携带**（自身代码无漏洞，仅因依赖了下方的 @intlify / express）。
- **间接依赖（isDirect=false）**：`@dcloudio/uni-cloud`/`uni-console`/`uni-h5-vite`/`uni-mp-compiler`/`uni-mp-vite`/`uni-push`/`uni-stat`、`@intlify/*`、`express`、`path-to-regexp`、`jpeg-js`。

### 按 dev / production
- **production dependencies（后端运行时）**：升级前唯一可疑项是 express，但**后端 express 实际解析为 4.22.2（已修复）**，被标记的 `express@4.20.0` 是构建工具内部副本（见下）。→ **后端 production high = 0（修复前即如此）**。
- **devDependencies / 构建期**：21 个 high 全部落在前端 uni-app 构建链与其内部 dev server。

### 按根因（21 high 收敛为 3 簇）
| 根因簇 | 漏洞 | 来源 | 性质 |
|---|---|---|---|
| **A. @intlify 原型污染**（GHSA-p2ph-7g93-hw3m，`handleFlatJson`） | `@intlify/core-base` `message-compiler` `message-resolver` `runtime` `vue-devtools`（5）+ 连带 13 个 `@dcloudio/*` | `@dcloudio/uni-cli-shared` 死锁 `@intlify/core-base@9.1.9`/`vue-devtools@9.1.9`/`shared@9.1.9` | 构建期（i18n 编译） |
| **B. express / path-to-regexp ReDoS** | `express@4.20.0` `path-to-regexp@0.1.10` `body-parser` `cookie` | `@dcloudio/vite-plugin-uni` 内置 dev server | dev / 构建期 |
| **C. jpeg-js DoS**（无限循环/资源耗尽） | `jpeg-js@0.3.7` | `@dcloudio/uni-mp-weixin → jimp@0.10.3`（小程序构建图片处理） | 构建期 |

> 说明：13 个 `@dcloudio/*` 包之所以被标 high，**几乎全部是因为传递依赖了簇 A 的旧 @intlify**；簇 A 一旦修复，它们自动从 high 降为 moderate。

---

## 3–6. 处置手段

直接依赖（@dcloudio/uni-*）由 uni-app 官方把 @intlify/jpeg-js 等**硬锁旧版**，无法通过升级直接依赖解决；故对间接依赖统一用 **`package.json` overrides** 锁定到官方安全版本（root `package.json`）：

```jsonc
"overrides": {
  "@intlify/core-base": "9.14.5",   // 簇A：折叠掉 message-resolver/runtime，message-compiler→9.14.5
  "@intlify/shared": "9.14.5",      // 簇A：uni-cli-shared 直接依赖的 shared@9.1.9
  "@intlify/vue-devtools": "9.14.5",// 簇A：9.1.9 是 message-resolver/runtime 的入口，9.14.5 已不再依赖
  "express": "^4.22.2",             // 簇B：dev server express 4.20.0 → 4.22.2（path-to-regexp/body-parser/cookie 一并修复）
  "jpeg-js": "^0.4.4"               // 簇C：0.3.7 → 0.4.4（修复 DoS）
}
```

`npm why` 追溯结论：
- `vue-i18n` 直接依赖实际解析为 **9.14.5（本就安全）**，无需处理；漏洞全来自 uni-cli-shared 内部的旧 @intlify。
- `@intlify/message-resolver`/`runtime` 仅由 `@intlify/core-base@9.1.9` 与 `vue-devtools@9.1.9` 引入；将二者提到 9.14.5 后这两个易受攻击包**从依赖树消失**。

**关键操作**：overrides 加入后须**重新解析依赖树**才生效——
```bash
rm -rf node_modules frontend/node_modules backend/node_modules package-lock.json
npm install
cd backend && npx prisma generate   # 清装后需重新生成 Prisma Client
```
（仅 `npm install` 不删 lockfile/node_modules 时，npm 会复用旧解析，overrides 不生效——本轮已踩坑并解决。）

---

## 7. 修复后验证（实测全绿）

| 步骤 | 命令 | 结果 |
|---|---|---|
| 应用 overrides | `rm -rf node_modules … && npm install` | ✅ core-base 9.14.5 / vue-devtools 9.14.5 / jpeg-js 0.4.4 / express 4.22.2，message-resolver 已移除 |
| 审计 | `npm audit` | ✅ **0 high**（37→22，仅余 moderate） |
| 前端类型检查 | `npm run typecheck` | ✅ exit 0（Node 22 & 24） |
| H5 构建 | `npm run build:h5` | ✅ Build complete |
| 小程序构建 | `build:mp-weixin` | ✅ Build complete |
| 聚合门禁 | `npm run check` | ✅ PASS（Node 22.22.3 LTS 与 Node 24.14.0 双版本） |
| 后端 | `tsc --noEmit` + `build` | ✅ 0 报错 + 构建通过 |
| 全链路 | `npm run test:e2e` | ✅ **PASS=25 / FAIL=0**（express 4.22.2 运行时正常） |

> 重点：@intlify 提到 9.14.5（uni-cli-shared 期望 9.1.9）、jpeg-js 提到 0.4.4（jimp 期望 0.3.x）后，**uni-app H5/小程序构建链仍完全正常**——同大版本 API 兼容，构建产物正常生成。

---

## 8. 剩余 22 moderate 说明（按验收要求）

剩余 22 moderate 收敛为 4 个根因，**全部为前端构建工具 / 本地 dev server**：

| 根因 | 代表 advisory | 来源 | 影响面 |
|---|---|---|---|
| **vite / esbuild dev server** | `server.fs.deny` 绕过、dev server 任意请求读取响应、路径穿越（共 ~16 条 vite + esbuild） | `vite`、`@dcloudio/uni-h5-vite`、`uni-mp-vite`、`vite-plugin-uni` | **仅本地开发 dev server** |
| **ws** | 未初始化内存泄露 | dev server websocket | **仅本地开发** |
| **postcss** | CSS Stringify `</style>` XSS | `@dcloudio/uni-nvue-styler`（nvue 样式编译） | **构建期** |
| **jimp / phin** | phin 重定向带敏感头 | `@dcloudio/uni-mp-weixin → jimp`（小程序构建图片处理） | **构建期** |

逐条回答验收三问：

1. **是否只存在于本地构建阶段？**
   是。这些都是 **vite/esbuild/ws 开发服务器** 与 **postcss/jimp/phin 构建期处理** 的工具，仅在 `npm run dev:*` / `npm run build:*` 时于开发者机器上运行。

2. **是否进入生产包？**
   **否。** H5/小程序的部署产物是 `dist/` 下的**静态打包文件**（HTML/JS/CSS + 图片），由 nginx 等静态托管。vite/esbuild/ws/postcss/jimp/phin 是构建器，**其代码不会被打进 dist，也不会在已部署应用中执行**。
   - 后端 production 依赖树 `npm audit --omit=dev` = **0 vulnerabilities**。
   - 根 `npm audit --omit=dev` 仍显示 18 moderate，是 **npm 静态分析的归类假象**：`@dcloudio/uni-app`/`uni-h5`/`uni-mp-weixin` 被声明在 `dependencies`，npm 便把它们的**构建期传递依赖**（vite/esbuild/jimp）也算作 "production"。实际运行时这些工具并不执行。

3. **是否影响上线？**
   **不影响。** 风险面是「开发者本地 dev server 被同网段恶意网页探测」(vite/esbuild/ws) 与「构建机处理恶意素材」(postcss/jimp)，属**开发/CI 环境**议题，不触达线上用户与生产服务。
   缓解建议（非阻塞）：本地 dev server 勿暴露公网、CI 仅处理可信素材；待 uni-app 官方放出基于新版 vite/esbuild 的发行版后随之升级即可彻底清零。

---

## 结论

- ✅ **验收主指标达成：production high = 0**（后端 production 树 0 漏洞；全部 21 个 high 已清除）。
- ✅ typecheck / build:h5 / 小程序构建 / e2e 全部通过，双 Node 版本一致。
- ⚠️ 残留 22 moderate 均为**前端构建/ dev-server 工具链**，不进入生产包、不影响上线，根因在 uni-app 官方对 vite/esbuild 的版本锁定，待上游升级。

**改动文件**：`package.json`（新增 `overrides`）、`package-lock.json`（重解析）。新增 `audit-before.json` / `audit-after.json`。未改动业务代码。

# T25 ｜ UI 精修正式签收报告

> 日期：2026-06-03　执行人：测试工程师 / 验收负责人（AI）
> 方案（用户确认）：**先建统一设计令牌 → 逐页套用**；视觉基线 **Theme A · Refined Blue**（蓝白·克制）。
> 推进方式：B 模式（逐页确认）+ 末轮一次性收尾。
> 边界：不新增业务功能、不改 AI 生成逻辑、不改核心链路、不接 ESLint、不动占位模块 toast。

---

## 1. 设计令牌架构（单一事实来源）

| 文件 | 作用 |
|---|---|
| `frontend/src/styles/tokens.css` | 全站令牌：挂 `page{}`（H5 + 小程序都继承）。含 品牌色/背景/表面/文字/边框/状态色(ok·warn·danger·info)/圆角(8·12·16·pill)/阴影/间距/字号。**Theme A 为激活值，B(Warm Care)/C(Pro Indigo) 作注释备选**。 |
| `frontend/src/styles/common.css` | 薄通用类：`.ui-card / .ui-btn / .ui-chip / .ui-field / .ui-input / .ui-empty / .ui-notice`，全部引用令牌。 |
| `frontend/src/App.vue` | 全局 `@import` 注入上面两文件。 |

**可调性**：微调 A 改 `tokens.css` 一处即全站生效；整套换 B/C 把注释块的值挪进 `page{}` 即可，无需逐页改动。跨端已验证（令牌进小程序 `app.wxss`）。

## 2. 改动文件清单（全部仅样式层 / 配置层，零业务逻辑改动）

**新增**：`src/styles/tokens.css`、`src/styles/common.css`
**令牌化（页面/组件）**：
- `src/App.vue`（注入）
- `src/pages/login/index.vue`（登录）
- `src/pages/index/index.vue`（主框架：侧栏改浅色 + logo 品牌色块 + 选中圆角高亮 + **侧栏菜单图标**）
- `src/components/panels/MemoryPanel.vue`（去卡中卡 + 标题分隔线）
- `src/components/panels/RecordingPanel.vue`（状态 chip 统一令牌状态色）
- `src/components/panels/RecordingDetailPanel.vue`（100 处色值；**8 个 result-modules 无自带样式、全靠此文件全局类，一并受益**）
- `src/components/panels/TodoPanel.vue`、`SettingsPanel.vue`、`ToolsPanel.vue`、`ProjectsPanel.vue`、`ResourcesPanel.vue`、`DashboardPanel.vue`、`CustomToolBuilderPanel.vue`
- `src/components/PrivacyConsentModal.vue`、`AppStateBlock.vue`
- `src/pages/mine/index.vue`、`home/index.vue`、`ai/index.vue`（小程序三页）
**配置对齐**：`src/pages.json`（小程序 tabBar 原生色对齐品牌：selectedColor→#2563eb、bg→#f4f6fb、color→#9ca3af）
**清理**：删除临时预览页 `frontend/ui-preview.html`（A/B/C 对比脚手架，B/C 已存于 tokens.css 注释）

## 3. 完整闭环回归结果

| 项 | 命令 | 结果 |
|---|---|---|
| 前端类型门禁 | `npm run typecheck` | ✅ 0 报错 |
| H5 构建 | `npm run build:h5` | ✅ Build complete |
| 小程序构建 | `build:mp-weixin` | ✅ Build complete |
| 前端聚合门禁 | `npm run check` | ✅ PASS（Node 22.22.3 LTS） |
| 后端类型检查 | `tsc --noEmit` | ✅ 0 报错 |
| 后端构建 | `npm run build:backend` | ✅ PASS |
| 全链路 HTTP | `npm run test:e2e` | ✅ **PASS=25 / FAIL=0** |
| 后端 production 审计 | `npm audit --omit=dev` | ✅ **0 vulnerabilities** |

**浏览器实测（H5，Theme A 一致、0 console error）**：登录 → 主框架（浅色侧栏+图标）→ Memory → 录音列表（状态 chip 令牌色）→ 录音详情七 Tab → 待办 → 设置。

## 4. 硬编码色值最终状态

- **应用 UI 组件：0 处硬编码 hex**（全部走令牌）。
- **例外（设计内，合理保留）**：
  1. `src/utils/result-display.ts`（9 处）——**导出文档**（病历 PDF / 客户画像图片）的内联样式。导出走 `window.print()` iframe 与 SVG-foreignObject→canvas 管线，`page{}` 的 CSS 变量在其中**不解析**，必须用字面色值；取值为中性灰 + 琥珀提示、打印可读。
  2. `src/uni.scss`——uni-app 默认 SCSS 变量样板，组件未引用、惰性无害。
  3. `src/pages.json`——小程序 tabBar/导航栏为**原生配置**，只能字面 hex，已对齐 Theme A 品牌色。

## 5. 已知遗留（非阻塞，不属本轮范围）

- 前端 ESLint 未接（按要求）。
- 22 个 moderate 依赖漏洞（构建链/ dev-server 工具，不进生产包、不影响上线，详见 `docs/t24-card2-dependency-security.md`）。
- 占位模块（资源库/项目空间/院长看板/工具广场技能卡）功能化属路线图；本轮仅统一其视觉，未动 toast 行为。
- 导出文档样式如需与 Theme A 完全一致，可作为后续微调（将那 9 处字面值同步为 Theme A 取值）。

## 6. 签收结论

**T25 UI 精修：通过（PASS）。** 全站统一至 Theme A 设计令牌体系，核心链路视觉一致、闭环回归 100% 通过（typecheck / 双端构建 / 后端构建 / e2e 25 / 后端 production 0 漏洞）、0 console error，未引入任何 P0/P1，AI 生成与核心链路逻辑零改动。**具备进入下一阶段条件。**

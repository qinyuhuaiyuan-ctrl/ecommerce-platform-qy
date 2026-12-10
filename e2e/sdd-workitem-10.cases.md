---
tags: [TestCases, GWT, 商品列表, 价格区间筛选, 商品浏览, PB, standard]
description: sdd-workitem-10 的 B 类验收文本用例，12 条与承载 spec 的 test() 一一对应，覆盖 S-005、S-007、S-013～S-023 与 NFR-003/NFR-004/NFR-007
---

# sdd-workitem-10 — B 类验收文本用例（GWT）

- 承载 spec：`e2e/sdd-workitem-10.e2e.js`（Testing-only，test-engineer 所有）。
- 用例总数：12，与 spec 的 `test()` 一一对应（官方运行器实测 `Running 12 tests using 1 worker` → `12 passed`，见 `.playwright-cli/_tasks/sdd-workitem-10/B-E2E-official-run.log`）。
- 数据来源：`/api/**` 全部由 helpers 的 `page.route` 桩应答；fixture 由 `backend/src/main/resources/data.sql` **现场解析**派生（5 个分类、10 个商品），并在内存中注入 4 条测试专用商品（`TEST-PRICE` 前缀：99.50 / 100.00 / 100.01 已上架 + 128.00 已下架），**不修改种子脚本与任何产品代码**。
- 页面载体：`npm run build` 产出的 `frontend/dist` 由 `.playwright-cli/_tasks/sdd-workitem-10/serve-static.cjs` 静态托管（支持 SPA 回退），地址 `http://localhost:4310`。
- 运行配置：`.playwright-cli/_tasks/sdd-workitem-10/playwright.config.cjs`（testDir 指回本工作项 `e2e/`，workers:1、retries:0、`launchOptions.executablePath` 指向系统 Chrome 真实二进制）。
- 证据目录：`.playwright-cli/_tasks/sdd-workitem-10/`，每条用例按 `<B 编号>-<场景 slug>.png`（截图）与 `<B 编号>-<场景 slug>.json`（断言日志）落盘；汇总见 `B-E2E-run-summary.json`。
- 执行方式（真实事实）：本会话**官方运行器可用**，12 条全部由 `playwright test` 在真实 Chromium（系统 Chrome）中执行并通过，未使用进程内执行器。

## 上游依据

- 需求：`requirements.md` R-001、R-002、R-005～R-010 / S-005、S-007、S-013～S-023 / NFR-003、NFR-004、NFR-007。
- 方案：`design.md` 第 9 章 T-E2E-01～T-E2E-04（承载套件、覆盖清单、视觉验收点），第 10 章验收策略与命令。
- 审查移交：`code-review.md` 第 11 节 TE 关注点（乱序响应风险、双主题与双视口真实证据、CR-03 断言与种子数据交叉）。

## 桩的行为边界

桩按后端契约实现同一套过滤语义（`status=1` 恒等、可选 `categoryId` 等值、`price >= minPrice`、`price <= maxPrice`，`minPrice > maxPrice` 返回 HTTP 400 + `{code:400,message:"最小价格不能大于最大价格",data:null}`）。

因此本套件证明的是**前端请求通道、状态机、提示与渲染**；金额数值比较、闭区间端点、空串绑定、下架过滤等**后端语义**由 `test-report.md` 的 A 类（真实后端 8080 的真实 HTTP 请求）与开发侧真实 H2 集成测试承担，不以桩结果代替。

---

### B-E2E-01 — S-013 填写合法区间并触发查询只展示区间内已上架商品

- Requirement / Scenario：R-005、R-001 / S-013（正向）
- 承载 spec：`test('B-E2E-01 S-013 填写合法区间并触发查询只展示区间内已上架商品')`
- Given：商品列表页已加载全部已上架商品；筛选区含「最小价格/最大价格」两个输入（占位「不限」）与「查询」按钮，位于 `main.content` 内商品网格之前
- When：用户填写最小价格 100、最大价格 150 并点击「查询」
- Then：发出**一次**商品列表请求，参数为 `minPrice=100&maxPrice=150`（不含 `categoryId`、不含分页参数）；卡片恰好为闭区间 100..150 内的已上架商品（含端点 100.00），不含 99.00、99.50、199.00 与已下架商品；价格沿用「¥ + 数值」呈现；查询后两端输入保留
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-01-s013-range-filtered.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-01-s013-range-filtered.json`

### B-E2E-02 — S-014 逐字输入价格时不产生任何商品列表请求

- Requirement / Scenario：R-005 / S-014（边界）
- 承载 spec：`test('B-E2E-02 S-014 逐字输入价格时不产生任何商品列表请求')`
- Given：商品列表页已完成首次加载（1 次商品列表请求），列表为全部已上架商品
- When：用户分别在两个输入框逐字符键入 `100` 与 `150`（每字符间隔 60ms），全程不点击「查询」
- Then：累计商品列表请求数始终等于首次加载的 1 次；每次键入后请求数均未增加；列表卡片集合与分类保持不变；输入内容保留待用户提交
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-02-s014-typing-no-request.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-02-s014-typing-no-request.json`

### B-E2E-03 — S-015 两次不同区间先后触发时以最后一次为准且无新旧混合

- Requirement / Scenario：R-005 / S-015（边界）
- 承载 spec：`test('B-E2E-03 S-015 两次不同区间先后触发时以最后一次为准且无新旧混合')`
- Given：商品列表页已加载；用户先以 100..150 查询并按该区间展示
- When：用户改为 200..8000 再次点击「查询」
- Then：最后一次请求参数为 `minPrice=200&maxPrice=8000`；列表**整体替换**为最后一次区间的结果（条数与集合均与期望一致，且与第一次不同）；不出现旧区间残留卡片与新结果混合；两次显式查询各产生一次请求
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-03-s015-last-query-wins.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-03-s015-last-query-wins.json`

### B-E2E-04 — S-016 非法金额提交被页面拦截零请求且提示可读中文

- Requirement / Scenario：R-006 / S-016（异常）
- 承载 spec：`test('B-E2E-04 S-016 非法金额提交被页面拦截零请求且提示可读中文')`
- Given：商品列表页已加载全部已上架商品
- When：用户依次在最小价格输入 `abc`、`-1`、`1.234`、`1,000`、`￥99`、`1e3`、`.5`、`99.`，并在最大价格输入 `abc`、`2.345`，每次点击「查询」
- Then：每次提交都不发起商品列表请求；列表保持不变；提示位显示对应字段的可读中文提示（最小/最大价格分别为「最小价格格式不正确…」「最大价格格式不正确…」），提示可见且可读；对应输入框标记 `aria-invalid="true"`；非法输入内容保留以便修正
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-04-s016-invalid-amount-blocked.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-04-s016-invalid-amount-blocked.json`

### B-E2E-05 — S-017 最小价格大于最大价格在页面内拦截且不出现服务端错误

- Requirement / Scenario：R-007 / S-017（异常/边界）
- 承载 spec：`test('B-E2E-05 S-017 最小价格大于最大价格在页面内拦截且不出现服务端错误')`
- Given：商品列表页已加载全部已上架商品
- When：用户填写最小价格 200、最大价格 100 并点击「查询」
- Then：页面内提示「最小价格不能大于最大价格」（可读中文）；不发起商品列表请求、浏览器未收到任何 400 响应；未出现服务端错误提示；当前列表与输入保持不变；区间错误不把字段标为格式非法
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-05-s017-invalid-range-blocked.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-05-s017-invalid-range-blocked.json`

### B-E2E-06 — S-018 修正输入后再次查询正常生效且提示消失

- Requirement / Scenario：R-007、R-005 / S-018（异常恢复）
- 承载 spec：`test('B-E2E-06 S-018 修正输入后再次查询正常生效且提示消失')`
- Given：用户先以非法金额 `abc` 提交（产生格式错误提示、零请求）
- When：用户把输入修正为 100 与 150 并点击「查询」
- Then：错误提示不再呈现（文本清空且提示位隐藏）、`aria-invalid` 复位；只产生一次请求且使用修正后的最小价格；列表按 100..150 展示
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-06-s018-fixed-query-applied.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-06-s018-fixed-query-applied.json`

### B-E2E-07 — S-019 清空两端价格后列表恢复不限价格

- Requirement / Scenario：R-008 / S-019（正向）
- 承载 spec：`test('B-E2E-07 S-019 清空两端价格后列表恢复不限价格')`
- Given：页面已按 100..150 展示筛选结果
- When：用户清空最小价格与最大价格两个输入并点击「查询」
- Then：请求中**不带** `minPrice` 与 `maxPrice`（不发空串、不按 0 处理）；列表恢复为全部已上架商品；两端输入为空；分类选择保持「全部分类」
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-07-s019-clear-both-restores.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-07-s019-clear-both-restores.json`

### B-E2E-08 — S-020 仅清空一端时只解除该侧限制

- Requirement / Scenario：R-008 / S-020（边界）
- 承载 spec：`test('B-E2E-08 S-020 仅清空一端时只解除该侧限制')`
- Given：页面已按 100..150 展示筛选结果
- When：用户先只清空最小价格（保留最大 150）查询，再只清空最大价格（保留最小 100）查询
- Then：第一次请求不带 `minPrice`、`maxPrice=150` 继续生效，结果等于只按上限 150 筛选；第二次请求不带 `maxPrice`、`minPrice=100` 继续生效，结果等于只按下限 100 筛选；被清空一侧输入为空，保留一侧仍显示其取值
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-08-s020-clear-one-side.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-08-s020-clear-one-side.json`

### B-E2E-09 — S-021 切换分类后已生效的价格条件继续参与筛选

- Requirement / Scenario：R-009、R-005、R-002 / S-021（正向）、S-007（分类内无命中）
- 承载 spec：`test('B-E2E-09 S-021 切换分类后已生效的价格条件继续参与筛选')`
- Given：用户已按 100..150 查询（未选分类，全部已上架商品范围内生效）
- When：用户点击「服装」分类，随后点击「食品」分类
- Then：切到「服装」的请求同时携带 `categoryId` 与生效的 `minPrice`/`maxPrice`，结果为「新分类 + 生效区间」的交集，且无需重新填写价格；切到「食品」时该分类下区间内无商品，列表为空但请求仍携带两个价格参数，分类高亮与已填价格输入保持可见、不被重置
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-09-s021-category-keeps-price.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-09-s021-category-keeps-price.json`

### B-E2E-10 — S-022 未触发查询的输入改动不因切换分类而生效

- Requirement / Scenario：R-009 / S-022（边界）
- 承载 spec：`test('B-E2E-10 S-022 未触发查询的输入改动不因切换分类而生效')`
- Given：生效条件为 100..150；用户把输入改成 300 与 500 但**未**点击「查询」
- When：用户点击「图书」分类切换
- Then：切换分类的请求仍使用最近一次显式查询生效的 100/150（不使用未提交的 300/500）；结果为「图书 + 100..150」；未提交的输入在切换后仍可见；只有点击「查询」后 300/500 才生效且分类条件延续
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-10-s022-pending-input-not-applied.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-10-s022-pending-input-not-applied.json`

### B-E2E-11 — S-023 服务端 400 可读消息在页面提示且不渲染失败结果

- Requirement / Scenario：R-006、R-005 / S-023（异常）
- 承载 spec：`test('B-E2E-11 S-023 服务端 400 可读消息在页面提示且不渲染失败结果')`
- Given：页面已按 100..150 成功展示结果；随后桩按后端契约对该次查询返回 HTTP 400 + `{code:400,message:"最小价格不能大于最大价格",data:null}`（模拟调用方直接以非法区间调用接口）
- When：用户点击「查询」并收到该 400 响应
- Then：页面显示服务端返回的可读中文消息（「最小价格不能大于最大价格」）且提示可见；已渲染的卡片保持查询前状态（失败响应不被当作商品结果渲染）；最后一次商品列表响应状态确为 400
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-11-s023-server-error-shown.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-11-s023-server-error-shown.json`

### B-E2E-12 — S-005 区间无命中与双主题窄屏下筛选区可辨认无横向滚动

- Requirement / Scenario：R-001 / S-005（异常/边界）；NFR-003、NFR-004（视觉与可辨认）；S-007 的「不新增空结果文案」前端取舍
- 承载 spec：`test('B-E2E-12 S-005 区间无命中与双主题窄屏下筛选区可辨认无横向滚动')`
- Given：区间 1000..2000 在 fixture 中没有任何已上架商品；页面分别在白天/黑夜主题与桌面 1440×900 / 窄屏 390×844 下打开
- When：用户以该区间查询，并在两个主题、两个视口下查看筛选区与列表区域
- Then：列表区域没有任何商品卡片，且页面**未新增**「暂无商品/没有找到/暂无数据/无商品/没有商品」类空结果文案（沿用既有空白表现）；白天与黑夜主题下筛选区标签「最小价格/最大价格」与按钮「查询」均可见、可读，且两主题下筛选区背景与文字取色不同（确实切换主题）、正文对比度 ≥ 4.5:1；窄屏下沿用既有 2 列网格、无横向滚动（`scrollWidth === clientWidth`）、输入框与按钮同宽、筛选区宽度不超出视口
- 证据：`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-12-s005-empty-desktop-light.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-12-s005-empty-desktop-dark.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-12-s005-empty-mobile-light.png`、`.playwright-cli/_tasks/sdd-workitem-10/B-E2E-12-s005-empty-and-theme-viewport.json`

---

## 文本用例 ↔ 自动化用例 1:1 对照

| B-E2E 编号 | R/S | GWT 文本位置 | 承载 spec 的 `test()` 标题（逐字） | 执行结果 |
|---|---|---|---|---|
| B-E2E-01 | R-005、R-001 / S-013 | 本文件「B-E2E-01 — S-013」 | `B-E2E-01 S-013 填写合法区间并触发查询只展示区间内已上架商品` | PASS |
| B-E2E-02 | R-005 / S-014 | 本文件「B-E2E-02 — S-014」 | `B-E2E-02 S-014 逐字输入价格时不产生任何商品列表请求` | PASS |
| B-E2E-03 | R-005 / S-015 | 本文件「B-E2E-03 — S-015」 | `B-E2E-03 S-015 两次不同区间先后触发时以最后一次为准且无新旧混合` | PASS |
| B-E2E-04 | R-006 / S-016 | 本文件「B-E2E-04 — S-016」 | `B-E2E-04 S-016 非法金额提交被页面拦截零请求且提示可读中文` | PASS |
| B-E2E-05 | R-007 / S-017 | 本文件「B-E2E-05 — S-017」 | `B-E2E-05 S-017 最小价格大于最大价格在页面内拦截且不出现服务端错误` | PASS |
| B-E2E-06 | R-007、R-005 / S-018 | 本文件「B-E2E-06 — S-018」 | `B-E2E-06 S-018 修正输入后再次查询正常生效且提示消失` | PASS |
| B-E2E-07 | R-008 / S-019 | 本文件「B-E2E-07 — S-019」 | `B-E2E-07 S-019 清空两端价格后列表恢复不限价格` | PASS |
| B-E2E-08 | R-008 / S-020 | 本文件「B-E2E-08 — S-020」 | `B-E2E-08 S-020 仅清空一端时只解除该侧限制` | PASS |
| B-E2E-09 | R-009、R-002 / S-021、S-007 | 本文件「B-E2E-09 — S-021」 | `B-E2E-09 S-021 切换分类后已生效的价格条件继续参与筛选` | PASS |
| B-E2E-10 | R-009 / S-022 | 本文件「B-E2E-10 — S-022」 | `B-E2E-10 S-022 未触发查询的输入改动不因切换分类而生效` | PASS |
| B-E2E-11 | R-006、R-005 / S-023 | 本文件「B-E2E-11 — S-023」 | `B-E2E-11 S-023 服务端 400 可读消息在页面提示且不渲染失败结果` | PASS |
| B-E2E-12 | R-001 / S-005；NFR-003、NFR-004 | 本文件「B-E2E-12 — S-005」 | `B-E2E-12 S-005 区间无命中与双主题窄屏下筛选区可辨认无横向滚动` | PASS |

- 文本用例数：12
- spec `test()` 数：12
- 对照行数：12
- 是否 1:1：是（`B-E2E-01`～`B-E2E-12` 编号与标题逐字对应；表中标题与本文件各小节「承载 spec」行引用同一字符串，逐条执行结果与耗时见 `.playwright-cli/_tasks/sdd-workitem-10/B-E2E-run-summary.json`）

## 用例数核对方法

```text
$ grep -c "^test(" e2e/sdd-workitem-10.e2e.js
12
$ grep -c "^### B-E2E-" e2e/sdd-workitem-10.cases.md
12
```

## 未纳入本套件的事项

- 后端金额数值语义、闭区间端点、空串绑定、下架过滤的真实数据库行为：由 A 类真实 HTTP 与开发侧真实 H2 集成测试承担（见 `test-report.md` A-3 与 D 节）。
- 购物车/下单/支付链路：本次改动不涉及，未在本套件重复覆盖；既有 workitem-6 套件作为 C 类回归原样重跑。

---
tags: [Memory, 索引]
description: 当前工作区归档经验入口，按 scope 与关键词索引已归档条目
---
# Memory 索引

| 条目 | scope | 关键词 | 日期 | 来源工作项 |
|---|---|---|---|---|
| [受限子会话的 spawn EPERM 不等于产品构建失败](entries/2026-11-23__frontend__sandbox-eperm-vs-build-failure.md) | frontend | esbuild、spawn EPERM、构建阻塞、环境与行为 RED 区分 | 2026-11-23 | sdd-workitem-5 |
| [vite/esbuild spawn EPERM 与可移植工具链恢复](entries/2026-11-25__frontend__vite-esbuild-spawn-eperm-and-portable-toolchain.md) | frontend | spawn EPERM、stdio pipe、npm ci --ignore-scripts、ByteBuddy attach、回执哈希复核、临时工具链 | 2026-11-25 | sdd-workitem-6 |
| [命名 H2 内存库被多个测试上下文共享导致种子数据叠加](entries/2026-12-10__backend__named-h2-db-shared-by-test-contexts.md) | backend | H2 命名内存库、@SpringBootTest、上下文缓存、data.sql 重复插入、测试隔离 | 2026-12-10 | sdd-workitem-10 |
| [MyBatis-Plus QueryWrapper 参数 map 延迟物化](entries/2026-12-10__backend__mybatis-plus-wrapper-params-lazy-materialization.md) | backend | MyBatis-Plus、QueryWrapper、paramNameValuePairs、延迟求值、单元测试断言 | 2026-12-10 | sdd-workitem-10 |
| [静态托管访问 Origin 与后端 CORS 白名单不一致](entries/2026-12-10__infra__static-hosting-origin-vs-cors-allowlist.md) | infra | CORS、Origin、localhost/127.0.0.1、静态托管、Playwright 空列表 | 2026-12-10 | sdd-workitem-10 |
| [SQL 初始化脚本字符集与平台默认字符集失配导致中文乱码](entries/2026-11-25__backend__sql-init-encoding-vs-platform-charset.md) | backend | spring.sql.init.encoding、GBK/CP936、种子数据乱码、字面量断言、双击复发检测 | 2026-11-25 | sdd-workitem-6 |

不迁入历史任务、测试结果或其他项目经验。
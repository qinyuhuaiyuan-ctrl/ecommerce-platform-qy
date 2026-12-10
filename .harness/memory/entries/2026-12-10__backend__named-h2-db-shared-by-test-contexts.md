---
tags: [Memory, backend, H2, Spring-Boot, 测试数据污染, @SpringBootTest]
description: 新增 @SpringBootTest 上下文与既有测试共享命名 H2 内存库时，schema.sql 幂等而 data.sql 纯 INSERT，种子数据会静默叠加
---

# 命名 H2 内存库被多个测试上下文共享导致种子数据叠加

- **来源工作项**：`sdd-workitem-10`（商品列表价格区间筛选）
- **日期**：2026-12-10
- **范围**：backend

## 症状

- 新增一个 `@SpringBootTest` 测试类后，既有 `@SpringBootTest` 测试的种子数据断言翻倍（5 分类 → 10、10 商品 → 20），既有测试由绿转红，而单个测试类单独运行全部通过。

## 根因

- Spring Test 的上下文缓存键包含是否 web 环境、是否 `@AutoConfigureMockMvc` 等维度；不同键会产生第二个 ApplicationContext。
- 项目 H2 使用命名内存库 `jdbc:h2:mem:ecommerce`，第二个上下文在同一库再次执行 `spring.sql.init` 的 `schema.sql` + `data.sql`：`schema.sql` 用 `IF NOT EXISTS` 无错，`data.sql` 是纯 INSERT，于是种子数据被重复插入。

## 修复

- 给新测试上下文声明独立库名（`@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:<suite>;...")`），并在测试类内清理自己插入的数据（`@AfterEach`）。

## 防复发措施

- 新增 `@SpringBootTest` 类时先确认是否会与既有测试共享命名内存库；注入数据必须使用可识别前缀/分类并自行清理。
- 新增 `@SpringBootTest(properties=...)` 的库名要写进测试类注释，便于后续测试复用同一约定。

## 防复发落地文件

- `backend/src/test/java/com/ecommerce/service/ProductPriceFilterIntegrationTest.java`、`.harness/codebase-guide/backend-arch.md`。

## 复发检测方式

- 既有种子断言数量突然翻倍、或“全量 mvn test 红 / 单类跑绿”同时出现，即优先检查是否有新上下文复用了命名内存库。

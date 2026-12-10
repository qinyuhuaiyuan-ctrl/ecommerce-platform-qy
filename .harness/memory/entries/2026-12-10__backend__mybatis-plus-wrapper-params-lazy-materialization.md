---
tags: [Memory, backend, MyBatis-Plus, QueryWrapper, 单元测试, 延迟求值]
description: MyBatis-Plus 3.5.5 的 QueryWrapper 条件值在 SQL 片段物化时才写入 paramNameValuePairs，直接断言参数 map 会读到空结果
---

# MyBatis-Plus QueryWrapper 参数 map 延迟物化

- **来源工作项**：`sdd-workitem-10`（商品列表价格区间筛选）
- **日期**：2026-12-10
- **范围**：backend

## 症状

- 断言 MyBatis-Plus `QueryWrapper` 的 `getParamNameValuePairs()` 时得到空 map，而同一 wrapper 生成的 SQL 片段里明显包含 `#{ew.paramNameValuePairs.MPGENVAL2}`。

## 根因

- MP 3.5.5 的条件值通过 `ISqlSegment` lambda 延迟写入，只有在 SQL 片段被物化（`getSqlSegment()` 或实际执行 SQL）时才存入 `paramNameValuePairs`；断言顺序不同会读到未填充的 map。

## 修复

- 测试辅助方法先调用一次 `getExpression().getSqlSegment()`，再读取参数 map；正式实现不受影响。

## 防复发措施

- 对 wrapper 的断言统一走“先物化、再取参数”的辅助函数，不在用例里直接读 map。
- 断言应同时覆盖 SQL 片段（如包含 `price`/`category_id`）与参数值，避免只验证其中一半。

## 防复发落地文件

- `backend/src/test/java/com/ecommerce/service/impl/ProductServiceImplTest.java`。

## 复发检测方式

- wrapper 断言出现“SQL 片段有占位符、参数 map 为空”且结果随断言顺序变化，即为延迟物化未处理。

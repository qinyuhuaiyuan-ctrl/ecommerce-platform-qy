---
tags: [Memory, frontend, CORS, Origin, Playwright, 静态托管, 受限环境]
description: 后端 CORS 只允许 localhost:5173 时，用 127.0.0.1 打开静态托管页面会让所有 /api 请求被浏览器拦截，表现为页面无数据而接口本身 200
---

# 静态托管访问 Origin 与后端 CORS 白名单不一致

- **来源工作项**：`sdd-workitem-10`（商品列表价格区间筛选）
- **日期**：2026-12-10
- **范围**：infra

## 症状

- 用系统 Chrome 走 `playwright-core` 做页面核对时，商品列表页始终没有商品卡片，`waitForSelector('.product-card')` 超时；直接用 curl 请求接口为 200。

## 根因

- 后端 `CorsConfig` 只允许 `http://localhost:5173`；浏览器用 `http://127.0.0.1:5173` 打开时 Origin 不匹配，`/api` 请求被 CORS 拦截。

## 修复

- 静态托管与浏览器访问统一使用 `http://localhost:5173`；构建时用 `VITE_API_BASE_URL` 指向 `http://localhost:8080/api`，不修改源码与 vite 配置。

## 防复发措施

- 受限环境做浏览器渲染前，先确认允许的 Origin、dev 代理与 API base 三者一致；把 dev 代理与 CORS 的差异写进验证指南。
- 页面“无数据 + 接口 200”时先看浏览器 console 的 CORS 错误，再怀疑业务逻辑。

## 防复发落地文件

- `.harness/codebase-guide/dev-recipes.md`。

## 复发检测方式

- 浏览器页面空列表、Network 中 `/api` 请求被 block、后端日志却收到请求或 curl 正常，即为 Origin 白名单不一致。

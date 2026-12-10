---
tags: [代码库, 后端]
description: 后端结构与运行配置事实
---
# 后端

来源：backend/pom.xml、src/main/resources/application.yml 及 Java 路径清单。Java 17、Spring Boot 3.2.0、MyBatis-Plus 3.5.5；controller/service/mapper/entity/dto 分目录，涉及用户、分类、商品、购物车、订单和助手。

配置端口 8080，H2 内存库 ecommerce；`spring.sql.init.mode=always`，每次启动执行 `schema.sql` 与 `data.sql`（`data-locations` 取 Spring Boot 默认 `optional:classpath*:data.sql`）。自 sdd-workitem-6 起在 `spring.sql.init` 下显式声明 `encoding: UTF-8`：脚本字符集不再依赖 JVM 默认字符集，中文 Windows（JDK17 默认 GBK）与 Linux/CI 行为一致。此前该配置缺失，种子中文在中文 Windows 上被按平台字符集解码成不可读字符，只能靠 `-Dfile.encoding=UTF-8` 启动参数偶然绕开，而暂存启动脚本与 jar 形态不带该参数。`SeedDataEncodingTest` 以 `@SpringBootTest` 加载真实上下文，断言 5 条分类名与 10 条商品名/描述与 `data.sql` 中文字面量逐字一致、且不含替换字符，同时断言 `image_url` 仍为源码树取值 `/src/assets/images/*.png`（后端不改写该取值，解析发生在前端）。助手依赖外部服务及 DEEPSEEK_API_KEY；本次未调用。主题是否需要后端保存尚待确认，不据此新增接口或数据约定。

商品列表价格区间筛选（sdd-workitem-10 起，端点仍是 `GET /api/products`）：`ProductController.list` 新增两个 `@RequestParam(required = false) BigDecimal` 参数 `minPrice`/`maxPrice` 并透传给 `ProductService.listProducts(Long, BigDecimal, BigDecimal)`；原单参 `listProducts(Long)` 保留并委托三参实现（`SeedDataEncodingTest` 等既有调用不变）。`ProductServiceImpl` 在 `minPrice != null` 时追加 `ge("price", …)`、`maxPrice != null` 时追加 `le("price", …)`，保留既有 `status = 1`、非空 `category_id` 等值与 `create_time` 倒序，无分页；`minPrice` 严格大于 `maxPrice` 时抛 `com.ecommerce.exception.InvalidPriceRangeException("最小价格不能大于最大价格")`，等值合法。控制器内的局部 `@ExceptionHandler(InvalidPriceRangeException.class)` 返回 HTTP 400 与 `Result.error(400, message)`（`data` 为 null）；`Result` 只新增 `error(Integer, String)` 重载，既有 `success(T)` 与 `error(String)`（HTTP 200 + `code=500`）保持不变，其余四处 `Result.error(String)` 调用点未改动。空串参数由 Spring 的 `StringToNumber` 转换器绑定为 null（不发空串、不按 0 处理），实测 `GET /api/products?minPrice=&maxPrice=` 返回 200 与全部 10 条上架商品。

本轮的自动化覆盖：`ProductServiceImplTest`（Mockito，条件构造与校验语义）、`ProductControllerTest`（MockMvc standalone，400 响应体/等值 200/空串与缺省参数透传）、`ProductPriceFilterIntegrationTest`（`@SpringBootTest` + `@AutoConfigureMockMvc`，真实 H2 上 S-001～S-008、S-011、S-012 与 99 与 99.00 等值）。注意 MyBatis-Plus 3.5.5 的 `paramNameValuePairs` 在 SQL 片段物化时才写入，断言前需先取一次 `getSqlSegment()`。集成测试使用独立 H2 库名 `jdbc:h2:mem:price-filter`：与 `SeedDataEncodingTest` 共用默认库名时两个不同测试上下文会重复执行 `data.sql`，使既有种子数量断言失败。

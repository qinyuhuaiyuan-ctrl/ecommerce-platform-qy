package com.ecommerce.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.ecommerce.entity.Product;
import com.ecommerce.exception.InvalidPriceRangeException;
import com.ecommerce.mapper.ProductMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * W-03：真实 H2 上的价格区间集成测试。
 * 覆盖 S-001～S-008、S-011、S-012 与 NFR-001（99 与 99.00 等值）；
 * 测试数据以 category_id=999、名称前缀 TEST-PRICE- 注入并在用例内清理，不修改 data.sql。
 *
 * <p>本测试使用独立的 H2 内存库（{@code jdbc:h2:mem:price-filter}）：与 {@code SeedDataEncodingTest}
 * 共用默认库名时，两个不同的 Spring 测试上下文会先后对同一命名内存库执行 data.sql，
 * 使既有种子数据重复，破坏既有断言。独立库名保持既有测试基线不变。</p>
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:price-filter;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER"
})
@AutoConfigureMockMvc
class ProductPriceFilterIntegrationTest {

    private static final long TEST_CATEGORY_ID = 999L;

    @Autowired
    private ProductService productService;

    @Autowired
    private ProductMapper productMapper;

    @Autowired
    private MockMvc mockMvc;

    @BeforeEach
    void insertPriceFixtures() {
        insertProduct("TEST-PRICE-99.00", "99.00", 1);
        insertProduct("TEST-PRICE-99.50", "99.50", 1);
        insertProduct("TEST-PRICE-100.00", "100.00", 1);
        insertProduct("TEST-PRICE-100.01", "100.01", 1);
        insertProduct("TEST-PRICE-150.00", "150.00", 1);
        insertProduct("TEST-PRICE-OFF-100.00", "100.00", 0);
    }

    @AfterEach
    void deletePriceFixtures() {
        productMapper.delete(new QueryWrapper<Product>().eq("category_id", TEST_CATEGORY_ID));
    }

    private void insertProduct(String name, String price, int status) {
        Product product = new Product();
        product.setName(name);
        product.setDescription("价格区间集成测试数据");
        product.setPrice(new BigDecimal(price));
        product.setStock(1);
        product.setCategoryId(TEST_CATEGORY_ID);
        product.setImageUrl("");
        product.setStatus(status);
        productMapper.insert(product);
    }

    private List<String> names(List<Product> products) {
        return products.stream().map(Product::getName).sorted().toList();
    }

    private long statusOneTotal() {
        Long total = productMapper.selectCount(new QueryWrapper<Product>().eq("status", 1));
        return total == null ? 0 : total;
    }

    @Test
    @DisplayName("S-001 仅下限：结果价格均不低于下限，且包含等值商品")
    void onlyMinPriceKeepsProductsAtOrAboveBoundary() {
        List<String> result = names(productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("100.00"), null));

        assertEquals(List.of("TEST-PRICE-100.00", "TEST-PRICE-100.01", "TEST-PRICE-150.00"), result,
                "仅下限查询应包含等于下限的商品并排除低于下限的商品");
    }

    @Test
    @DisplayName("S-002 仅上限：结果价格均不高于上限，且包含等值商品")
    void onlyMaxPriceKeepsProductsAtOrBelowBoundary() {
        List<String> result = names(productService.listProducts(
                TEST_CATEGORY_ID, null, new BigDecimal("100.00")));

        assertEquals(List.of("TEST-PRICE-100.00", "TEST-PRICE-99.00", "TEST-PRICE-99.50"), result,
                "仅上限查询应包含等于上限的商品并排除高于上限的商品");
    }

    @Test
    @DisplayName("S-003 双端闭区间：恰好包含区间内（含两端点）商品")
    void closedRangeIncludesBothEndpoints() {
        List<String> result = names(productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("99.00"), new BigDecimal("100.00")));

        assertEquals(List.of("TEST-PRICE-100.00", "TEST-PRICE-99.00", "TEST-PRICE-99.50"), result,
                "闭区间应同时包含两个端点，排除 100.01 与 150.00");
    }

    @Test
    @DisplayName("S-004/S-010 等值区间：min == max 合法且只返回该金额商品")
    void equalRangeReturnsOnlyThatAmount() {
        List<String> result = names(productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("100.00"), new BigDecimal("100.00")));

        assertEquals(List.of("TEST-PRICE-100.00"), result, "等值区间只应返回价格等于该金额的上架商品");
    }

    @Test
    @DisplayName("S-005 区间无命中：返回空列表且不抛异常")
    void emptyRangeReturnsEmptyList() {
        List<Product> result = productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("100.02"), new BigDecimal("149.99"));

        assertTrue(result.isEmpty(), "区间内无商品时应返回空列表，实际为 " + names(result));
    }

    @Test
    @DisplayName("S-008 已下架商品不因价格命中而出现")
    void offShelfProductsNeverAppear() {
        long offShelf = productMapper.selectCount(new QueryWrapper<Product>()
                .eq("category_id", TEST_CATEGORY_ID).eq("status", 0));
        assertEquals(1L, offShelf, "测试前提：应存在 1 条价格命中区间但已下架的测试商品");

        List<String> result = names(productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("100.00"), new BigDecimal("100.00")));

        assertFalse(result.contains("TEST-PRICE-OFF-100.00"), "已下架商品不得出现在结果中");
        assertEquals(List.of("TEST-PRICE-100.00"), result);
    }

    @Test
    @DisplayName("S-006 分类 + 价格：结果同时满足分类与闭区间")
    void categoryAndPriceApplyTogether() {
        List<String> result = names(productService.listProducts(2L, new BigDecimal("100"), null));

        assertEquals(List.of("牛仔裤"), result,
                "分类 2 中价格不低于 100 的种子商品应只有“牛仔裤”，实际为 " + result);
    }

    @Test
    @DisplayName("S-007 分类有商品但区间内无命中：返回空结果")
    void categoryWithoutRangeHitReturnsEmpty() {
        List<Product> result = productService.listProducts(2L, new BigDecimal("1000"), null);

        assertTrue(result.isEmpty(), "分类 2 中不存在价格不低于 1000 的商品，实际为 " + names(result));
    }

    @Test
    @DisplayName("S-009 非法区间：服务层抛出 InvalidPriceRangeException")
    void invalidRangeIsRejectedByService() {
        InvalidPriceRangeException exception = assertThrows(InvalidPriceRangeException.class,
                () -> productService.listProducts(TEST_CATEGORY_ID, new BigDecimal("200"), new BigDecimal("100")));

        assertEquals("最小价格不能大于最大价格", exception.getMessage());
    }

    @Test
    @DisplayName("S-009 非法区间：真实 MVC 返回 HTTP 400、可读中文且无商品数据")
    void invalidRangeReturnsHttp400WithoutProductData() throws Exception {
        mockMvc.perform(get("/api/products").param("minPrice", "200").param("maxPrice", "100"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400))
                .andExpect(jsonPath("$.message").value("最小价格不能大于最大价格"))
                .andExpect(jsonPath("$.data").value(nullValue()));
    }

    @Test
    @DisplayName("S-011 不传价格：与三参全空结果一致，且无分页")
    void legacySingleArgumentMatchesEmptyPriceQuery() {
        List<Long> legacy = productService.listProducts(null).stream().map(Product::getId).toList();
        List<Long> explicit = productService.listProducts(null, null, null).stream().map(Product::getId).toList();

        assertEquals(legacy, explicit, "单参重载与三参全空必须返回同一结果");
        assertTrue(legacy.size() >= 10, "种子数据的 10 条上架商品必须仍可查询，实际 " + legacy.size());
        assertEquals(statusOneTotal(), legacy.size(), "未提供价格条件时不得分页或截断结果");
    }

    @Test
    @DisplayName("S-012 空串价格参数：等价于该侧不限制（真实 MVC 绑定）")
    void blankPriceParamsBehaveAsUnlimited() throws Exception {
        mockMvc.perform(get("/api/products").param("minPrice", "").param("maxPrice", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.length()").value((int) statusOneTotal()));
    }

    @Test
    @DisplayName("NFR-001 数值语义：99 与 99.00 等价，按数值而非字符串比较")
    void numericBoundaryIsEquivalentForDifferentRepresentations() {
        List<String> integerForm = names(productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("99"), null));
        List<String> decimalForm = names(productService.listProducts(
                TEST_CATEGORY_ID, new BigDecimal("99.00"), null));

        assertEquals(integerForm, decimalForm, "99 与 99.00 必须视为同一金额");
        assertEquals(List.of("TEST-PRICE-100.00", "TEST-PRICE-100.01", "TEST-PRICE-150.00",
                "TEST-PRICE-99.00", "TEST-PRICE-99.50"), integerForm, "99 与 99.00 的等值商品都应命中");
    }
}

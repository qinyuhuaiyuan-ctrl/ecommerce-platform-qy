package com.ecommerce.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.ecommerce.entity.Product;
import com.ecommerce.exception.InvalidPriceRangeException;
import com.ecommerce.mapper.ProductMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * W-01 / W-03：价格区间查询条件与非法区间校验的单元测试（Mockito，无 Spring 上下文）。
 * 覆盖 S-001～S-012 中与条件构造、校验语义、兼容行为相关的部分。
 */
@ExtendWith(MockitoExtension.class)
class ProductServiceImplTest {

    @Mock
    private ProductMapper productMapper;

    @InjectMocks
    private ProductServiceImpl productService;

    @SuppressWarnings("unchecked")
    private QueryWrapper<Product> captureWrapper() {
        ArgumentCaptor<QueryWrapper<Product>> captor = ArgumentCaptor.forClass(QueryWrapper.class);
        verify(productMapper).selectList(captor.capture());
        QueryWrapper<Product> wrapper = captor.getValue();
        assertNotNull(wrapper, "服务层必须使用 QueryWrapper 构造查询条件");
        return wrapper;
    }

    private String whereSegment(QueryWrapper<Product> wrapper) {
        return wrapper.getExpression().getSqlSegment().toLowerCase();
    }

    /**
     * MyBatis-Plus 3.5.5 的参数值在 SQL 片段物化时才写入 paramNameValuePairs，
     * 因此这里先取一次 getSqlSegment()，避免断言顺序影响结果。
     */
    private Collection<Object> params(QueryWrapper<Product> wrapper) {
        wrapper.getExpression().getSqlSegment();
        return wrapper.getParamNameValuePairs().values();
    }

    private boolean hasParamValue(QueryWrapper<Product> wrapper, BigDecimal expected) {
        return params(wrapper).stream()
                .filter(BigDecimal.class::isInstance)
                .map(BigDecimal.class::cast)
                .anyMatch(value -> value.compareTo(expected) == 0);
    }

    @Test
    @DisplayName("S-001 仅下限：追加 price >= 最小价格")
    void onlyMinPriceAddsGreaterOrEqualCondition() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null, new BigDecimal("100.00"), null);

        QueryWrapper<Product> wrapper = captureWrapper();
        assertTrue(whereSegment(wrapper).contains("price >="), "应追加 price >= 条件，实际 SQL：" + whereSegment(wrapper));
        assertFalse(whereSegment(wrapper).contains("price <="), "不得追加 price <= 条件");
        assertTrue(hasParamValue(wrapper, new BigDecimal("100.00")), "价格边界值应以数值参数传递");
    }

    @Test
    @DisplayName("S-002 仅上限：追加 price <= 最大价格")
    void onlyMaxPriceAddsLessOrEqualCondition() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null, null, new BigDecimal("100.00"));

        QueryWrapper<Product> wrapper = captureWrapper();
        assertTrue(whereSegment(wrapper).contains("price <="), "应追加 price <= 条件，实际 SQL：" + whereSegment(wrapper));
        assertFalse(whereSegment(wrapper).contains("price >="), "不得追加 price >= 条件");
    }

    @Test
    @DisplayName("S-003 双端闭区间：同时追加 ge 与 le")
    void bothPricesAddClosedRangeConditions() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null, new BigDecimal("99.00"), new BigDecimal("100.00"));

        QueryWrapper<Product> wrapper = captureWrapper();
        String segment = whereSegment(wrapper);
        assertTrue(segment.contains("price >=") && segment.contains("price <="),
                "闭区间需同时追加两端条件，实际 SQL：" + segment);
        assertTrue(hasParamValue(wrapper, new BigDecimal("99.00")));
        assertTrue(hasParamValue(wrapper, new BigDecimal("100.00")));
    }

    @Test
    @DisplayName("S-012 两端为空：不追加任何价格条件，也不按 0 处理")
    void nullPricesAddNoPriceCondition() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null, null, null);

        QueryWrapper<Product> wrapper = captureWrapper();
        String segment = whereSegment(wrapper);
        assertFalse(segment.contains("price"), "空值不得追加价格条件，实际 SQL：" + segment);
        assertFalse(params(wrapper).contains(0), "空值不得被当作 0 处理");
        assertFalse(params(wrapper).contains(BigDecimal.ZERO), "空值不得被当作 0 处理");
    }

    @Test
    @DisplayName("S-004/S-010 等值区间合法：min == max 不抛异常")
    void equalMinAndMaxDoesNotThrow() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        List<Product> result = productService.listProducts(null, new BigDecimal("99.00"), new BigDecimal("99.00"));

        QueryWrapper<Product> wrapper = captureWrapper();
        assertTrue(whereSegment(wrapper).contains("price >=") && whereSegment(wrapper).contains("price <="),
                "等值区间仍按闭区间查询");
        assertNotNull(result);
    }

    @Test
    @DisplayName("S-009 非法区间：min > max 抛 InvalidPriceRangeException 且不查询")
    void minGreaterThanMaxThrowsInvalidPriceRangeException() {
        InvalidPriceRangeException exception = assertThrows(InvalidPriceRangeException.class,
                () -> productService.listProducts(null, new BigDecimal("200"), new BigDecimal("100")));

        assertEquals("最小价格不能大于最大价格", exception.getMessage(), "错误信息须为可读中文常量");
        verify(productMapper, never()).selectList(any());
    }

    @Test
    @DisplayName("S-006 分类 + 价格：分类等值与价格条件同时生效")
    void categoryAndPricesCombine() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(2L, new BigDecimal("10"), new BigDecimal("100"));

        QueryWrapper<Product> wrapper = captureWrapper();
        String segment = whereSegment(wrapper);
        assertTrue(segment.contains("category_id ="), "应保留分类等值条件，实际 SQL：" + segment);
        assertTrue(segment.contains("price >=") && segment.contains("price <="), "应同时追加价格条件");
        assertTrue(params(wrapper).contains(2L), "分类值应以参数传递");
    }

    @Test
    @DisplayName("S-008/S-011 保留 status=1 与 create_time 倒序，无分页")
    void keepsStatusFilterAndCreateTimeDescOrderWithoutPaging() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null, new BigDecimal("99.00"), new BigDecimal("100.00"));

        QueryWrapper<Product> wrapper = captureWrapper();
        String segment = whereSegment(wrapper);
        assertTrue(segment.contains("status ="), "仅上架条件必须保留，实际 SQL：" + segment);
        assertEquals(List.of(1), params(wrapper).stream()
                .filter(Integer.class::isInstance)
                .map(Integer.class::cast)
                .filter(value -> value == 1)
                .toList(), "status 条件取值应为 1");

        assertTrue(segment.contains("order by create_time desc"),
                "排序规则必须保持 create_time 倒序，实际 SQL：" + segment);
        assertFalse(segment.contains("limit"), "本次不得引入分页，实际 SQL：" + segment);
        assertFalse(segment.contains("offset"), "本次不得引入分页，实际 SQL：" + segment);
    }

    @Test
    @DisplayName("S-011 单参重载：委托三参实现且不追加价格条件")
    void singleArgOverloadDelegatesWithoutPriceConditions() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null);

        QueryWrapper<Product> wrapper = captureWrapper();
        String segment = whereSegment(wrapper);
        assertFalse(segment.contains("price"), "既有单参调用不得追加价格条件，实际 SQL：" + segment);
        assertFalse(segment.contains("category_id"), "categoryId 为空时不追加分类条件");
    }

    @Test
    @DisplayName("S-011 单参重载传分类：仍按分类过滤且不追加价格条件")
    void singleArgOverloadWithCategoryKeepsCategoryFilter() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(3L);

        String segment = whereSegment(captureWrapper());
        assertTrue(segment.contains("category_id ="), "传分类时仍按分类过滤，实际 SQL：" + segment);
        assertFalse(segment.contains("price"), "单参重载不得追加价格条件，实际 SQL：" + segment);
    }

    @Test
    @DisplayName("NFR-001 数值比较：99 与 99.00 语义等值，使用 BigDecimal 参数")
    void priceBoundaryUsesNumericBigDecimalComparison() {
        when(productMapper.selectList(any())).thenReturn(List.of());

        productService.listProducts(null, new BigDecimal("99"), new BigDecimal("99.00"));

        QueryWrapper<Product> wrapper = captureWrapper();
        long decimalParams = params(wrapper).stream().filter(BigDecimal.class::isInstance).count();
        assertEquals(2L, decimalParams,
                "两个价格边界均应以 BigDecimal 参数传递，避免字符串比较，实际参数：" + params(wrapper));
        assertTrue(hasParamValue(wrapper, new BigDecimal("99")));
    }
}

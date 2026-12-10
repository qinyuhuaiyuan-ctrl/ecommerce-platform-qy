package com.ecommerce.controller;

import com.ecommerce.entity.Product;
import com.ecommerce.exception.InvalidPriceRangeException;
import com.ecommerce.service.ProductService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * W-02 / W-03：控制器参数绑定与 400 响应体的接口单测（MockMvc standalone，不加载 Spring 上下文）。
 * 覆盖 S-009～S-012 与 NFR-002（既有错误通道不变）。
 */
class ProductControllerTest {

    private ProductService productService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        productService = mock(ProductService.class);
        ProductController controller = new ProductController();
        ReflectionTestUtils.setField(controller, "productService", productService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    private Product product(long id, String name, String price) {
        Product product = new Product();
        product.setId(id);
        product.setName(name);
        product.setPrice(new BigDecimal(price));
        return product;
    }

    @Test
    @DisplayName("S-009 非法区间：HTTP 400 + code=400 + 可读中文 + data 为 null")
    void invalidPriceRangeReturns400WithReadableMessageAndNoData() throws Exception {
        when(productService.listProducts(isNull(), org.mockito.ArgumentMatchers.eq(new BigDecimal("200")),
                org.mockito.ArgumentMatchers.eq(new BigDecimal("100"))))
                .thenThrow(new InvalidPriceRangeException("最小价格不能大于最大价格"));

        mockMvc.perform(get("/api/products").param("minPrice", "200").param("maxPrice", "100"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400))
                .andExpect(jsonPath("$.message").value("最小价格不能大于最大价格"))
                .andExpect(jsonPath("$.data").value(nullValue()));
    }

    @Test
    @DisplayName("S-010 等值区间：min == max 返回 200 正常结果")
    void equalPricesReturn200WithProducts() throws Exception {
        when(productService.listProducts(isNull(), org.mockito.ArgumentMatchers.eq(new BigDecimal("50")),
                org.mockito.ArgumentMatchers.eq(new BigDecimal("50"))))
                .thenReturn(List.of(product(1L, "等值商品", "50.00")));

        mockMvc.perform(get("/api/products").param("minPrice", "50").param("maxPrice", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].name").value("等值商品"));
    }

    @Test
    @DisplayName("S-012 空串参数：绑定为 null 并原样透传（不作为 0 处理）")
    void blankPriceParamsBindToNull() throws Exception {
        when(productService.listProducts(isNull(), isNull(), isNull())).thenReturn(List.of());

        mockMvc.perform(get("/api/products").param("minPrice", "").param("maxPrice", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(productService).listProducts(null, null, null);
    }

    @Test
    @DisplayName("S-011 无参数：服务层收到 (null, null, null)")
    void missingParamsPassNulls() throws Exception {
        when(productService.listProducts(isNull(), isNull(), isNull())).thenReturn(List.of());

        mockMvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(productService).listProducts(null, null, null);
    }

    @Test
    @DisplayName("R-001/R-002 参数透传：categoryId、minPrice、maxPrice 按契约传给服务层")
    void passesContractParametersToService() throws Exception {
        when(productService.listProducts(org.mockito.ArgumentMatchers.eq(2L),
                org.mockito.ArgumentMatchers.eq(new BigDecimal("10")),
                org.mockito.ArgumentMatchers.eq(new BigDecimal("100"))))
                .thenReturn(List.of());

        mockMvc.perform(get("/api/products")
                        .param("categoryId", "2")
                        .param("minPrice", "10")
                        .param("maxPrice", "100"))
                .andExpect(status().isOk());

        verify(productService).listProducts(2L, new BigDecimal("10"), new BigDecimal("100"));
    }

    @Test
    @DisplayName("NFR-002 既有单商品错误通道保持 HTTP 200 + code=500")
    void existingGetByIdErrorChannelUnchanged() throws Exception {
        when(productService.getProduct(99L)).thenReturn(null);

        mockMvc.perform(get("/api/products/99"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(500))
                .andExpect(jsonPath("$.message").value("商品不存在"));
    }
}

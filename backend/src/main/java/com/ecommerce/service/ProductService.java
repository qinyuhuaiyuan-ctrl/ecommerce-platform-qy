package com.ecommerce.service;

import com.ecommerce.entity.Product;
import java.math.BigDecimal;
import java.util.List;

public interface ProductService {
    List<Product> listProducts(Long categoryId);
    List<Product> listProducts(Long categoryId, BigDecimal minPrice, BigDecimal maxPrice);
    Product getProduct(Long id);
}

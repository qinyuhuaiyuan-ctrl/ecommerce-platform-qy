package com.ecommerce.exception;

/**
 * 商品价格区间非法（最小价格严格大于最大价格）的业务异常。
 * 由 {@code ProductServiceImpl} 抛出，并由 {@code ProductController} 的局部异常处理转为 HTTP 400。
 */
public class InvalidPriceRangeException extends RuntimeException {

    public InvalidPriceRangeException(String message) {
        super(message);
    }
}

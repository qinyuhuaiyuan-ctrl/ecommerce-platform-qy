import { describe, expect, it } from 'vitest'
import { AMOUNT_PATTERN, PRICE_MESSAGES, validatePriceRange } from '../../src/utils/priceFilter'

describe('priceFilter 合法金额定义（NFR-001）', () => {
  it('公开与设计一致的金额正则与三条中文文案', () => {
    expect(AMOUNT_PATTERN.source).toBe('^\\d+(\\.\\d{1,2})?$')
    expect(PRICE_MESSAGES.min).toBe('最小价格格式不正确，请输入不小于 0 且最多两位小数的金额')
    expect(PRICE_MESSAGES.max).toBe('最大价格格式不正确，请输入不小于 0 且最多两位小数的金额')
    expect(PRICE_MESSAGES.range).toBe('最小价格不能大于最大价格')
  })

  it('接受整数、一位与两位小数金额', () => {
    for (const [raw, expected] of [['99', 99], ['99.00', 99], ['99.5', 99.5], ['0', 0], ['001', 1]]) {
      const result = validatePriceRange(raw, '')
      expect(result.ok, `金额 ${raw} 应为合法`).toBe(true)
      expect(result.minPrice).toBe(expected)
      expect(result.maxPrice).toBeNull()
    }
  })

  it('去除首尾空白后判定合法', () => {
    const result = validatePriceRange(' 99 ', ' 100.00 ')
    expect(result.ok).toBe(true)
    expect(result.minPrice).toBe(99)
    expect(result.maxPrice).toBe(100)
  })

  it('拒绝非数字、负数、超过两位小数、货币符号、千分位、单位与科学计数（S-016）', () => {
    for (const raw of ['abc', '-1', '1.234', '1,000', '￥99', '¥99', '99元', '1e3', '.5', '99.', '+5', '  ']) {
      const result = validatePriceRange(raw, '')
      if (raw === '  ') {
        expect(result.ok, '纯空白视为未填写').toBe(true)
        expect(result.minPrice).toBeNull()
        continue
      }
      expect(result.ok, `金额 ${raw} 应为非法`).toBe(false)
    }
  })

  it('非法最小价格归属 min 字段并给出可读中文提示', () => {
    const result = validatePriceRange('abc', '100')
    expect(result.ok).toBe(false)
    expect(result.field).toBe('min')
    expect(result.message).toBe(PRICE_MESSAGES.min)
    expect(result.minPrice).toBeNull()
    expect(result.maxPrice).toBeNull()
  })

  it('非法最大价格归属 max 字段并给出可读中文提示', () => {
    const result = validatePriceRange('10', '1.234')
    expect(result.ok).toBe(false)
    expect(result.field).toBe('max')
    expect(result.message).toBe(PRICE_MESSAGES.max)
  })

  it('两端都非法时优先提示最小价格', () => {
    const result = validatePriceRange('abc', 'x')
    expect(result.field).toBe('min')
    expect(result.message).toBe(PRICE_MESSAGES.min)
  })
})

describe('priceFilter 区间语义（R-006、R-007）', () => {
  it('最小价格大于最大价格时判定非法（S-017）', () => {
    const result = validatePriceRange('200', '100')
    expect(result.ok).toBe(false)
    expect(result.message).toBe(PRICE_MESSAGES.range)
  })

  it('最小价格等于最大价格时合法（S-010）', () => {
    const result = validatePriceRange('99', '99.00')
    expect(result.ok).toBe(true)
    expect(result.minPrice).toBe(99)
    expect(result.maxPrice).toBe(99)
  })

  it('按“分”整数比较，避免浮点误差', () => {
    expect(validatePriceRange('0.10', '0.09').ok).toBe(false)
    expect(validatePriceRange('0.09', '0.10').ok).toBe(true)
    expect(validatePriceRange('0.30', '0.3').ok).toBe(true)
  })

  it('两端为空表示不限价格，不按 0 处理（S-019、S-012）', () => {
    const result = validatePriceRange('', '')
    expect(result.ok).toBe(true)
    expect(result.minPrice).toBeNull()
    expect(result.maxPrice).toBeNull()
  })

  it('仅清空一端时该侧为 null，另一端继续生效（S-020）', () => {
    expect(validatePriceRange('', '100')).toMatchObject({ ok: true, minPrice: null, maxPrice: 100 })
    expect(validatePriceRange('10', '')).toMatchObject({ ok: true, minPrice: 10, maxPrice: null })
  })
})

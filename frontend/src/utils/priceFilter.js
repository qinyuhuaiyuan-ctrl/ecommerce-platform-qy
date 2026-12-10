/**
 * 商品列表价格筛选的纯校验函数（无 Vue、无 axios、无主题依赖）。
 *
 * 合法金额定义（NFR-001）：去除首尾空白后，仅由数字与至多一个小数点组成、
 * 非负、小数位不超过两位的十进制数。空值表示该侧不限制。
 */

export const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/

export const PRICE_MESSAGES = {
  min: '最小价格格式不正确，请输入不小于 0 且最多两位小数的金额',
  max: '最大价格格式不正确，请输入不小于 0 且最多两位小数的金额',
  range: '最小价格不能大于最大价格'
}

const toText = (raw) => String(raw === null || raw === undefined ? '' : raw).trim()

const toCents = (text) => Math.round(Number(text) * 100)

const failure = (field, message) => ({ ok: false, minPrice: null, maxPrice: null, field, message })

/**
 * 校验价格区间原文。
 *
 * @param {string|number} rawMin 最小价格原文
 * @param {string|number} rawMax 最大价格原文
 * @returns {{ok: boolean, minPrice: number|null, maxPrice: number|null, field: string, message: string}}
 *   失败时 `field` 为 `'min'`/`'max'`（格式非法）或 `'range'`（区间非法），`message` 为可读中文提示。
 */
export function validatePriceRange(rawMin, rawMax) {
  const minText = toText(rawMin)
  const maxText = toText(rawMax)

  if (minText && !AMOUNT_PATTERN.test(minText)) {
    return failure('min', PRICE_MESSAGES.min)
  }
  if (maxText && !AMOUNT_PATTERN.test(maxText)) {
    return failure('max', PRICE_MESSAGES.max)
  }

  const minPrice = minText ? Number(minText) : null
  const maxPrice = maxText ? Number(maxText) : null

  if (minPrice !== null && maxPrice !== null && toCents(minText) > toCents(maxText)) {
    return failure('range', PRICE_MESSAGES.range)
  }

  return { ok: true, minPrice, maxPrice, field: '', message: '' }
}

export default { AMOUNT_PATTERN, PRICE_MESSAGES, validatePriceRange }

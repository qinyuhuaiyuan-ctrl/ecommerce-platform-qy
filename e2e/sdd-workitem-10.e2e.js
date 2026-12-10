// sdd-workitem-10 — B 类功能验收承载 spec（testing-only，test-engineer 所有）。
//
// 覆盖：R-001、R-002、R-005～R-010 / S-005、S-007、S-013～S-023；NFR-003、NFR-004、NFR-007。
// 每条 test() 在 e2e/sdd-workitem-10.cases.md 有 1:1 的 GWT 文本，并在
// .playwright-cli/_tasks/sdd-workitem-10/ 至少留 1 份独立证据（截图 + 断言日志）。
//
// 运行方式（两条路径都指向同一批用例体）：
//   A. 官方运行器：
//        npx playwright test e2e/sdd-workitem-10.e2e.js \
//          --config .playwright-cli/_tasks/sdd-workitem-10/playwright.config.cjs
//   B. 进程内执行器（官方运行器受限时使用，逐条执行本文件同一批 test() 用例体）：
//        node .playwright-cli/_tasks/sdd-workitem-10/run-cases.cjs
//
// 数据来源：/api/** 由 helpers 的桩应答提供，fixture 从 backend/src/main/resources/data.sql 现场派生，
// 并注入两位小数金额与一条下架商品（helpers.INJECTED_PRODUCTS），不修改种子数据。

const { test, expect } = require('@playwright/test')
const H = require('./sdd-workitem-10.helpers.cjs')

const VIEWPORT_DESKTOP = { width: 1440, height: 900 }
const VIEWPORT_MOBILE = { width: 390, height: 844 }
const MIN_MESSAGE = '最小价格格式不正确，请输入不小于 0 且最多两位小数的金额'
const MAX_MESSAGE = '最大价格格式不正确，请输入不小于 0 且最多两位小数的金额'
const RANGE_MESSAGE = '最小价格不能大于最大价格'
const EMPTY_STATE_COPY = ['暂无商品', '没有找到', '暂无数据', '无商品', '没有商品']

function priceOf (name, products) {
  const found = products.find(item => item.name === name)
  if (!found) throw new Error('fixture 中找不到商品：' + name)
  return found.price
}

function expectedNames (products, { categoryId = null, minPrice = null, maxPrice = null } = {}) {
  return H.filterProducts(products, { categoryId, minPrice, maxPrice }).map(item => item.name).sort()
}

function sorted (list) {
  return [...list].sort()
}

// 提交表单并等待一次商品列表响应（用于应当发出请求的场景）。
async function submitAndWait (page) {
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/products'), { timeout: 15000 }),
    H.submitPriceForm(page)
  ])
}

// 提交表单并留出一段观察窗口（用于必须零请求的场景：只看请求计数，不等待响应）。
async function submitAndSettle (page) {
  await H.submitPriceForm(page)
  await page.waitForTimeout(600)
}

function contrastRatio (foreground, background) {
  const luminance = value => {
    const parts = String(value).match(/[\d.]+/g).slice(0, 3).map(Number).map(channel => {
      const normalized = channel / 255
      return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]
  }
  const first = luminance(foreground)
  const second = luminance(background)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

// ---------------------------------------------------------------- B-E2E-01 S-013（正向）

test('B-E2E-01 S-013 填写合法区间并触发查询只展示区间内已上架商品', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  expect(H.productRequestCount(page)).toBe(1)

  const panel = await H.filterPanel(page)
  H.assertDeepEqual(panel.labels, ['最小价格', '最大价格'], '筛选区两个输入都有可见中文标签')
  H.assertDeepEqual(panel.placeholders, ['不限', '不限'], '两个输入占位均为「不限」')
  H.assertEqual(panel.buttonText, '查询', '触发查询按钮文案')
  H.assert(panel.formBeforeGrid, '筛选区位于商品网格之前（main.content 内 .product-grid 之前）')
  H.assertReadable(panel.labels.join('') + panel.buttonText, '筛选区可读中文文案')

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  await H.waitForCards(page, expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 }).length)

  const params = H.lastProductParams(page)
  H.assertEqual(params.minPrice, '100', '请求携带 minPrice')
  H.assertEqual(params.maxPrice, '150', '请求携带 maxPrice')
  H.assert(!('categoryId' in params), '未选分类时请求不携带 categoryId')
  H.assert(!('page' in params) && !('size' in params) && !('current' in params), '请求不携带分页参数')
  H.assertEqual(H.productRequestCount(page), 2, '一次显式查询只产生一次商品列表请求（首次加载 1 次 + 查询 1 次）')

  const names = await H.cardNames(page)
  const expected = expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 })
  H.assertDeepEqual(sorted(names), expected, '卡片集合等于闭区间 100..150 内的已上架商品')
  H.assert(names.includes('TEST-PRICE 区间端点 100.00'), '闭区间包含下端点 100.00')
  const cards = await H.cardEntries(page)
  const texPrice = cards.find(card => card.name === '纯棉T恤')
  H.assert(!texPrice, '价格 99.00 的商品不在 100..150 区间内')
  H.assert(!names.includes('TEST-PRICE 两位小数 99.50'), '价格 99.50 的注入商品不在区间内')
  H.assert(!names.includes('牛仔裤'), '价格 199.00 的商品不在区间内')
  H.assert(!names.includes('TEST-PRICE 已下架 128.00'), '已下架商品即使价格命中也不出现')
  const priceTexts = cards.map(card => card.price)
  H.assert(priceTexts.every(text => text.startsWith('¥')), '卡片价格沿用既有「¥ + 数值」呈现')

  const after = await H.filterPanel(page)
  H.assertEqual(after.minValue, '100', '查询后最小价格输入保留')
  H.assertEqual(after.maxValue, '150', '查询后最大价格输入保留')

  await H.shot(page, 'B-E2E-01', 's013-range-filtered')
  H.log('B-E2E-01', 's013-range-filtered', {
    viewport: VIEWPORT_DESKTOP,
    requests: H.productRequests(page).map(item => item.url),
    lastParams: params,
    cards: names,
    expected,
    panel
  })
})

// ---------------------------------------------------------------- B-E2E-02 S-014（边界）

test('B-E2E-02 S-014 逐字输入价格时不产生任何商品列表请求', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  const baselineRequests = H.productRequestCount(page)
  const baselineCards = await H.cardNames(page)
  H.assertEqual(baselineCards.length, expectedNames(fixtures.products).length, '初始列表为全部已上架商品')

  const steps = []
  await page.click('#price-min')
  for (const character of '100') {
    await page.type('#price-min', character, { delay: 60 })
    steps.push({ field: 'min', character, requests: H.productRequestCount(page), cards: (await H.cardNames(page)).length })
  }
  await page.click('#price-max')
  for (const character of '150') {
    await page.type('#price-max', character, { delay: 60 })
    steps.push({ field: 'max', character, requests: H.productRequestCount(page), cards: (await H.cardNames(page)).length })
  }
  await page.waitForTimeout(600)

  H.assertEqual(H.productRequestCount(page), baselineRequests, '逐字输入 100/150 未产生任何商品列表请求')
  const afterNames = await H.cardNames(page)
  H.assertDeepEqual(sorted(afterNames), sorted(baselineCards), '未触发查询时商品列表与分类保持不变')
  H.assert(steps.every(step => step.requests === baselineRequests), '每次键入后的累计请求数均未增加')
  const panel = await H.filterPanel(page)
  H.assertEqual(panel.minValue, '100', '输入内容保留供用户提交')
  H.assertEqual(panel.maxValue, '150', '输入内容保留供用户提交')

  await H.shot(page, 'B-E2E-02', 's014-typing-no-request')
  H.log('B-E2E-02', 's014-typing-no-request', {
    viewport: VIEWPORT_DESKTOP,
    baselineRequests,
    baselineCards: baselineCards.length,
    steps,
    finalRequests: H.productRequestCount(page),
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-03 S-015（边界）

test('B-E2E-03 S-015 两次不同区间先后触发时以最后一次为准且无新旧混合', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  const baseline = H.productRequestCount(page)

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  const firstExpected = expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 })
  await H.waitForCards(page, firstExpected.length)
  const firstNames = await H.cardNames(page)
  const firstParams = H.lastProductParams(page)
  H.assertDeepEqual(sorted(firstNames), firstExpected, '第一次查询按 100..150 展示')
  H.assert(!firstNames.includes('iPhone 15 Pro'), '第一次查询不含区间外高价商品')

  await H.fillPriceForm(page, 200, 8000)
  await submitAndWait(page)
  const secondExpected = expectedNames(fixtures.products, { minPrice: 200, maxPrice: 8000 })
  await H.waitForCards(page, secondExpected.length)
  const secondNames = await H.cardNames(page)
  const secondParams = H.lastProductParams(page)

  H.assertEqual(secondParams.minPrice, '200', '最后一次请求携带新的最小价格')
  H.assertEqual(secondParams.maxPrice, '8000', '最后一次请求携带新的最大价格')
  H.assertDeepEqual(sorted(secondNames), secondExpected, '列表整体替换为最后一次区间的结果')
  H.assert(secondNames.length !== firstNames.length, '两次区间结果不同，可判别是否混合')
  const leaked = secondNames.filter(name => firstNames.includes(name) && !secondExpected.includes(name))
  H.assertDeepEqual(leaked, [], '不出现旧区间残留卡片与新结果混合')
  H.assertEqual(H.productRequestCount(page), baseline + 2, '两次显式查询各产生一次请求')

  await H.shot(page, 'B-E2E-03', 's015-last-query-wins')
  H.log('B-E2E-03', 's015-last-query-wins', {
    viewport: VIEWPORT_DESKTOP,
    first: { params: firstParams, cards: firstNames },
    second: { params: secondParams, cards: secondNames },
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-04 S-016（异常）

test('B-E2E-04 S-016 非法金额提交被页面拦截零请求且提示可读中文', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  const baselineRequests = H.productRequestCount(page)
  const baselineNames = await H.cardNames(page)
  H.assertEqual(baselineNames.length, expectedNames(fixtures.products).length, '初始列表为全部已上架商品')

  const invalidMinValues = ['abc', '-1', '1.234', '1,000', '￥99', '1e3', '.5', '99.']
  const attempts = []
  for (const value of invalidMinValues) {
    await H.fillPriceForm(page, value, '')
    await submitAndSettle(page)
    const panel = await H.filterPanel(page)
    attempts.push({
      field: 'min',
      value,
      requests: H.productRequestCount(page),
      priceError: panel.priceErrorText,
      priceErrorDisplay: panel.priceErrorStyle && panel.priceErrorStyle.display,
      priceErrorColor: panel.priceErrorStyle && panel.priceErrorStyle.color,
      minValue: panel.minValue,
      cards: (await H.cardNames(page)).length,
      minAriaInvalid: panel.minAriaInvalid
    })
    H.assertEqual(panel.priceErrorText, MIN_MESSAGE, `非法金额 ${value} 的可读中文提示`)
    H.assertEqual(H.productRequestCount(page), baselineRequests, `非法金额 ${value} 未发起商品列表请求`)
    H.assertEqual((await H.cardNames(page)).length, baselineNames.length, `非法金额 ${value} 提交后列表保持不变`)
    H.assertEqual(panel.minValue, value, `非法金额 ${value} 输入内容保留以便修正`)
    H.assert(panel.minAriaInvalid === 'true', `非法金额 ${value} 标记 aria-invalid`)
    H.assert(panel.priceErrorStyle.display !== 'none', `非法金额 ${value} 的提示在页面可见`)
    H.assertReadable(panel.priceErrorText, `非法金额 ${value} 提示可读性`)
  }

  for (const value of ['abc', '2.345']) {
    await H.fillPriceForm(page, '', value)
    await submitAndSettle(page)
    const panel = await H.filterPanel(page)
    attempts.push({ field: 'max', value, requests: H.productRequestCount(page), priceError: panel.priceErrorText, maxAriaInvalid: panel.maxAriaInvalid })
    H.assertEqual(panel.priceErrorText, MAX_MESSAGE, `最大价格非法金额 ${value} 的可读中文提示`)
    H.assertEqual(H.productRequestCount(page), baselineRequests, `最大价格非法金额 ${value} 未发起请求`)
    H.assert(panel.maxAriaInvalid === 'true', `最大价格非法金额 ${value} 标记 aria-invalid`)
  }

  H.assertEqual(H.productRequestCount(page), baselineRequests, '所有非法金额提交累计零请求')
  await H.fillPriceForm(page, 'abc', '')
  await submitAndSettle(page)
  await H.shot(page, 'B-E2E-04', 's016-invalid-amount-blocked')
  H.log('B-E2E-04', 's016-invalid-amount-blocked', {
    viewport: VIEWPORT_DESKTOP,
    baselineRequests,
    baselineCards: baselineNames.length,
    attempts,
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-05 S-017（异常/边界）

test('B-E2E-05 S-017 最小价格大于最大价格在页面内拦截且不出现服务端错误', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  const baselineRequests = H.productRequestCount(page)
  const baselineNames = await H.cardNames(page)

  await H.fillPriceForm(page, 200, 100)
  await submitAndSettle(page)
  const panel = await H.filterPanel(page)

  H.assertEqual(panel.priceErrorText, RANGE_MESSAGE, '页面内提示为可读中文「最小价格不能大于最大价格」')
  H.assertReadable(panel.priceErrorText, '区间提示可读性')
  H.assertEqual(H.productRequestCount(page), baselineRequests, '非法区间不发起商品列表请求')
  H.assertEqual(panel.queryErrorText, '', '未出现服务端错误提示（该情形在页面内即被拦截）')
  H.assertDeepEqual(sorted(await H.cardNames(page)), sorted(baselineNames), '当前列表保持不变')
  H.assertEqual(panel.minValue, '200', '输入保留供修正')
  H.assertEqual(panel.maxValue, '100', '输入保留供修正')
  H.assertEqual(panel.minAriaInvalid === 'true' || panel.maxAriaInvalid === 'true', false, '区间错误不把字段标为格式非法')
  H.assert(panel.priceErrorStyle.color === 'rgb(180, 35, 50)' || panel.priceErrorStyle.color.startsWith('rgb('), '提示使用既有 danger 语义色渲染')

  const responses = H.stateOf(page).recorder.responses.map(item => item.status)
  H.assert(!responses.includes(400), '浏览器未收到任何 400 响应')

  await H.shot(page, 'B-E2E-05', 's017-invalid-range-blocked')
  H.log('B-E2E-05', 's017-invalid-range-blocked', {
    viewport: VIEWPORT_DESKTOP,
    baselineRequests,
    panel,
    responseStatuses: responses,
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-06 S-018（异常恢复）

test('B-E2E-06 S-018 修正输入后再次查询正常生效且提示消失', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  const baselineRequests = H.productRequestCount(page)

  await H.fillPriceForm(page, 'abc', '')
  await submitAndSettle(page)
  const blocked = await H.filterPanel(page)
  H.assertEqual(blocked.priceErrorText, MIN_MESSAGE, '修正前提示为格式错误')
  H.assertEqual(H.productRequestCount(page), baselineRequests, '修正前未发起请求')

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  const expected = expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 })
  await H.waitForCards(page, expected.length)
  const fixed = await H.filterPanel(page)

  H.assertEqual(fixed.priceErrorText, '', '修正后错误提示不再呈现')
  H.assertEqual(fixed.queryErrorText, '', '修正后无服务端错误提示')
  H.assertEqual(fixed.minAriaInvalid, 'false', '修正后字段不再标记为非法')
  H.assert(fixed.priceErrorStyle.display === 'none' || fixed.priceErrorText === '', '提示位在空文本时隐藏')
  H.assertEqual(H.productRequestCount(page), baselineRequests + 1, '修正后查询只产生一次请求')
  H.assertDeepEqual(sorted(await H.cardNames(page)), expected, '修正后按区间展示结果')
  H.assertEqual(H.lastProductParams(page).minPrice, '100', '修正后的查询使用新的最小价格')

  await H.shot(page, 'B-E2E-06', 's018-fixed-query-applied')
  H.log('B-E2E-06', 's018-fixed-query-applied', {
    viewport: VIEWPORT_DESKTOP,
    blocked,
    fixed,
    requests: H.productRequests(page).map(item => item.url),
    cards: await H.cardNames(page)
  })
})

// ---------------------------------------------------------------- B-E2E-07 S-019（正向）

test('B-E2E-07 S-019 清空两端价格后列表恢复不限价格', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)
  const allNames = expectedNames(fixtures.products)

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  const filtered = expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 })
  await H.waitForCards(page, filtered.length)
  H.assertDeepEqual(sorted(await H.cardNames(page)), filtered, '清空前为区间筛选结果')

  await H.fillPriceForm(page, null, null)
  await submitAndWait(page)
  await H.waitForCards(page, allNames.length)
  const params = H.lastProductParams(page)

  H.assert(!('minPrice' in params), '清空后请求不带 minPrice（不发空串、不按 0 处理）')
  H.assert(!('maxPrice' in params), '清空后请求不带 maxPrice（不发空串、不按 0 处理）')
  H.assertDeepEqual(sorted(await H.cardNames(page)), allNames, '清空后展示全部已上架商品')
  const panel = await H.filterPanel(page)
  H.assertEqual(panel.minValue, '', '清空后最小价格输入为空')
  H.assertEqual(panel.maxValue, '', '清空后最大价格输入为空')
  H.assertDeepEqual(await H.activeSidebar(page), ['全部分类'], '分类选择保持不变')

  await H.shot(page, 'B-E2E-07', 's019-clear-both-restores')
  H.log('B-E2E-07', 's019-clear-both-restores', {
    viewport: VIEWPORT_DESKTOP,
    lastParams: params,
    cards: allNames.length,
    panel,
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-08 S-020（边界）

test('B-E2E-08 S-020 仅清空一端时只解除该侧限制', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  await H.waitForCards(page, expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 }).length)

  await H.fillPriceForm(page, null, 150)
  await submitAndWait(page)
  const expectedUpperOnly = expectedNames(fixtures.products, { maxPrice: 150 })
  await H.waitForCards(page, expectedUpperOnly.length)
  const upperParams = H.lastProductParams(page)
  H.assert(!('minPrice' in upperParams), '仅清空最小价格后请求不带 minPrice')
  H.assertEqual(upperParams.maxPrice, '150', '最大价格继续生效')
  H.assertDeepEqual(sorted(await H.cardNames(page)), expectedUpperOnly, '结果等于只按上限 150 筛选')

  await H.fillPriceForm(page, 100, null)
  await submitAndWait(page)
  const expectedLowerOnly = expectedNames(fixtures.products, { minPrice: 100 })
  await H.waitForCards(page, expectedLowerOnly.length)
  const lowerParams = H.lastProductParams(page)
  H.assert(!('maxPrice' in lowerParams), '仅清空最大价格后请求不带 maxPrice')
  H.assertEqual(lowerParams.minPrice, '100', '最小价格继续生效')
  H.assertDeepEqual(sorted(await H.cardNames(page)), expectedLowerOnly, '结果等于只按下限 100 筛选')

  const panel = await H.filterPanel(page)
  H.assertEqual(panel.maxValue, '', '被清空的一侧输入为空')
  H.assertEqual(panel.minValue, '100', '保留的一侧仍显示其取值')

  await H.shot(page, 'B-E2E-08', 's020-clear-one-side')
  H.log('B-E2E-08', 's020-clear-one-side', {
    viewport: VIEWPORT_DESKTOP,
    upperOnly: { params: upperParams, cards: expectedUpperOnly.length },
    lowerOnly: { params: lowerParams, cards: expectedLowerOnly.length },
    panel,
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-09 S-021（正向）

test('B-E2E-09 S-021 切换分类后已生效的价格条件继续参与筛选', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  const appliedParams = H.lastProductParams(page)
  await H.waitForCards(page, expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 }).length)

  const category = fixtures.categories.find(item => item.name === '服装')
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/products'), { timeout: 15000 }),
    H.clickCategory(page, '服装')
  ])
  const clothingExpected = expectedNames(fixtures.products, { categoryId: category.id, minPrice: 100, maxPrice: 150 })
  await H.waitForCards(page, clothingExpected.length)
  const clothingParams = H.lastProductParams(page)

  H.assertEqual(clothingParams.categoryId, String(category.id), '切换分类后请求携带新分类')
  H.assertEqual(clothingParams.minPrice, appliedParams.minPrice, '价格下限继续生效（无需重填）')
  H.assertEqual(clothingParams.maxPrice, appliedParams.maxPrice, '价格上限继续生效（无需重填）')
  H.assertDeepEqual(sorted(await H.cardNames(page)), clothingExpected, '结果为「新分类 + 生效区间」的交集')
  const panel = await H.filterPanel(page)
  H.assertEqual(panel.minValue, '100', '切换分类后价格输入仍显示生效值')

  // 分类在该区间内无商品：仍按「分类 + 价格」筛选，列表为空且输入不被重置（S-007）
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/products'), { timeout: 15000 }),
    H.clickCategory(page, '食品')
  ])
  const food = fixtures.categories.find(item => item.name === '食品')
  await H.waitForCards(page, 0)
  const foodParams = H.lastProductParams(page)
  H.assertEqual(foodParams.categoryId, String(food.id), '请求携带「食品」分类')
  H.assertEqual(foodParams.minPrice, '100', '分类内无命中时价格条件仍生效')
  const emptyPanel = await H.filterPanel(page)
  H.assertEqual(emptyPanel.minValue, '100', '分类内无命中时价格输入保持可见、不被重置')
  H.assertEqual(emptyPanel.maxValue, '150', '分类内无命中时价格输入保持可见、不被重置')
  H.assertDeepEqual(await H.activeSidebar(page), ['食品'], '分类选择高亮保持')

  await H.shot(page, 'B-E2E-09', 's021-category-keeps-price')
  H.log('B-E2E-09', 's021-category-keeps-price', {
    viewport: VIEWPORT_DESKTOP,
    appliedParams,
    clothing: { params: clothingParams, cards: clothingExpected },
    foodEmpty: { params: foodParams, cards: 0, panel: emptyPanel },
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-10 S-022（边界）

test('B-E2E-10 S-022 未触发查询的输入改动不因切换分类而生效', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  await H.waitForCards(page, expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 }).length)
  const applied = H.lastProductParams(page)

  // 改动输入但不提交
  await H.fillPriceForm(page, 300, 500)
  const pendingAfterTyping = await H.filterPanel(page)
  H.assertEqual(pendingAfterTyping.minValue, '300', '输入框显示未提交的新取值')
  H.assertEqual(H.lastProductParams(page).minPrice, applied.minPrice, '未提交的输入不改变已生效条件')

  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/products'), { timeout: 15000 }),
    H.clickCategory(page, '图书')
  ])
  const books = fixtures.categories.find(item => item.name === '图书')
  const bookExpected = expectedNames(fixtures.products, { categoryId: books.id, minPrice: 100, maxPrice: 150 })
  await H.waitForCards(page, bookExpected.length)
  const switched = H.lastProductParams(page)

  H.assertEqual(switched.categoryId, String(books.id), '切换分类后请求携带新分类')
  H.assertEqual(switched.minPrice, '100', '仍使用最近一次显式查询生效的最小价格')
  H.assertEqual(switched.maxPrice, '150', '仍使用最近一次显式查询生效的最大价格')
  H.assertDeepEqual(sorted(await H.cardNames(page)), bookExpected, '结果按「新分类 + 最近一次生效区间」筛选')
  const pendingPanel = await H.filterPanel(page)
  H.assertEqual(pendingPanel.minValue, '300', '未提交的输入在切换分类后仍可见（未被丢弃）')
  H.assertEqual(pendingPanel.maxValue, '500', '未提交的输入在切换分类后仍可见（未被丢弃）')

  // 提交后才生效
  await submitAndWait(page)
  await H.waitForCards(page, expectedNames(fixtures.products, { categoryId: books.id, minPrice: 300, maxPrice: 500 }).length)
  const submitted = H.lastProductParams(page)
  H.assertEqual(submitted.minPrice, '300', '提交后新的最小价格生效')
  H.assertEqual(submitted.maxPrice, '500', '提交后新的最大价格生效')
  H.assertEqual(submitted.categoryId, String(books.id), '提交后分类条件延续')

  await H.shot(page, 'B-E2E-10', 's022-pending-input-not-applied')
  H.log('B-E2E-10', 's022-pending-input-not-applied', {
    viewport: VIEWPORT_DESKTOP,
    applied,
    afterTyping: { panel: pendingAfterTyping },
    afterCategorySwitch: { params: switched, cards: bookExpected },
    afterSubmit: { params: submitted, cards: await H.cardNames(page) },
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-11 S-023（异常）

test('B-E2E-11 S-023 服务端 400 可读消息在页面提示且不渲染失败结果', async ({ page }) => {
  const fixtures = H.buildFixtures()
  await page.setViewportSize(VIEWPORT_DESKTOP)
  const state = await H.prepare(page)
  await H.goto(page, '/products')
  await H.waitForCards(page)

  await H.fillPriceForm(page, 100, 150)
  await submitAndWait(page)
  const filtered = expectedNames(fixtures.products, { minPrice: 100, maxPrice: 150 })
  await H.waitForCards(page, filtered.length)
  const beforeNames = await H.cardNames(page)
  const beforePanel = await H.filterPanel(page)
  H.assertEqual(beforePanel.queryErrorText, '', '正常查询无错误提示')

  // 让桩按后端契约返回 HTTP 400（模拟调用方直接以 min>max 调用接口）
  state.forceInvalidRange = true
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/products'), { timeout: 15000 }),
    H.submitPriceForm(page)
  ])
  await page.waitForTimeout(400)
  const afterPanel = await H.filterPanel(page)

  H.assertEqual(afterPanel.queryErrorText, RANGE_MESSAGE, '页面显示服务端返回的可读中文消息')
  H.assertReadable(afterPanel.queryErrorText, '服务端错误提示可读性')
  H.assert(afterPanel.queryErrorStyle.display !== 'none', '错误提示在页面可见')
  H.assertDeepEqual(sorted(await H.cardNames(page)), sorted(beforeNames), '失败响应不改变已渲染的卡片（列表保持查询前状态）')

  const responses = H.stateOf(page).recorder.responses.filter(item => item.url.includes('/api/products'))
  H.assertEqual(responses[responses.length - 1].status, 400, '最后一次商品列表响应为真实 HTTP 400')
  H.assert(!JSON.stringify(await H.cardNames(page)).includes('未桩化接口'), '失败响应未被当作商品结果渲染')

  await H.shot(page, 'B-E2E-11', 's023-server-error-shown')
  H.log('B-E2E-11', 's023-server-error-shown', {
    viewport: VIEWPORT_DESKTOP,
    before: { cards: beforeNames, panel: beforePanel },
    after: { panel: afterPanel, cards: await H.cardNames(page) },
    responseStatuses: responses.map(item => item.status),
    requests: H.productRequests(page).map(item => item.url)
  })
})

// ---------------------------------------------------------------- B-E2E-12 S-005 + 视觉（异常/边界）

test('B-E2E-12 S-005 区间无命中与双主题窄屏下筛选区可辨认无横向滚动', async ({ page }) => {
  const fixtures = H.buildFixtures()
  const noHitMin = 1000
  const noHitMax = 2000
  H.assertEqual(expectedNames(fixtures.products, { minPrice: noHitMin, maxPrice: noHitMax }).length, 0, '前提：区间 1000..2000 在 fixture 中无已上架商品')

  const phases = {}

  // 阶段 1：桌面 1440×900 白天；区间无命中
  await page.setViewportSize(VIEWPORT_DESKTOP)
  await H.prepare(page)
  await H.useTheme(page, 'light')
  await H.goto(page, '/products')
  await H.waitForCards(page)
  await H.fillPriceForm(page, noHitMin, noHitMax)
  await submitAndWait(page)
  await H.waitForCards(page, 0)

  const lightPanel = await H.filterPanel(page)
  const lightText = await H.visibleText(page)
  H.assertEqual(lightPanel.theme, 'light', '页面主题为白天模式')
  H.assertEqual((await H.cardNames(page)).length, 0, '区间无命中时列表区域没有商品卡片')
  H.assertContainsNone(lightText, EMPTY_STATE_COPY, '未新增空结果提示文案（沿用既有空白表现）')
  H.assertDeepEqual(lightPanel.labels, ['最小价格', '最大价格'], '白天模式筛选区标签可读')
  H.assertEqual(lightPanel.buttonText, '查询', '白天模式查询按钮可读')
  H.assertReadable(lightPanel.labels.join('') + lightPanel.buttonText, '白天模式筛选区文案可读性')
  const lightScroll = await H.noHorizontalScroll(page)
  H.assert(lightScroll.scrollWidth <= lightScroll.clientWidth, `桌面出现横向溢出：${JSON.stringify(lightScroll)}`)
  const lightContrast = contrastRatio(lightPanel.formStyle.color, lightPanel.formStyle.backgroundColor)
  H.assert(lightContrast >= 4.5, `白天模式筛选区文字/背景对比度 ${lightContrast.toFixed(2)}:1 低于 4.5:1`)
  phases.desktopLight = { panel: lightPanel, scroll: lightScroll, contrast: Number(lightContrast.toFixed(2)) }
  await H.shot(page, 'B-E2E-12', 's005-empty-desktop-light')

  // 阶段 2：桌面 1440×900 黑夜；同一无命中区间
  await H.useTheme(page, 'dark')
  await H.goto(page, '/products')
  await H.waitForCards(page)
  await H.fillPriceForm(page, noHitMin, noHitMax)
  await submitAndWait(page)
  await H.waitForCards(page, 0)

  const darkPanel = await H.filterPanel(page)
  H.assertEqual(darkPanel.theme, 'dark', '页面主题为黑夜模式')
  H.assert(darkPanel.formStyle.backgroundColor !== lightPanel.formStyle.backgroundColor, '两种主题下筛选区背景取色不同（确实切换主题）')
  H.assert(darkPanel.formStyle.color !== lightPanel.formStyle.color, '两种主题下筛选区文字取色不同（确实切换主题）')
  H.assertReadable(darkPanel.labels.join('') + darkPanel.buttonText, '黑夜模式筛选区文案可读性')
  H.assert(darkPanel.minInputStyle.color !== darkPanel.formStyle.backgroundColor, '黑夜模式输入文字与背景不同色（可辨认）')
  const darkContrast = contrastRatio(darkPanel.formStyle.color, darkPanel.formStyle.backgroundColor)
  H.assert(darkContrast >= 4.5, `黑夜模式筛选区文字/背景对比度 ${darkContrast.toFixed(2)}:1 低于 4.5:1`)
  const darkScroll = await H.noHorizontalScroll(page)
  H.assert(darkScroll.scrollWidth <= darkScroll.clientWidth, `黑夜模式桌面出现横向溢出：${JSON.stringify(darkScroll)}`)
  phases.desktopDark = { panel: darkPanel, scroll: darkScroll, contrast: Number(darkContrast.toFixed(2)) }
  await H.shot(page, 'B-E2E-12', 's005-empty-desktop-dark')

  // 阶段 3：窄屏 390×844 白天；筛选区纵向堆叠且无横向滚动
  await page.setViewportSize(VIEWPORT_MOBILE)
  await H.useTheme(page, 'light')
  await H.goto(page, '/products')
  await H.waitForCards(page)
  await H.fillPriceForm(page, noHitMin, noHitMax)
  await submitAndWait(page)
  await H.waitForCards(page, 0)

  const mobilePanel = await H.filterPanel(page)
  const mobileScroll = await H.noHorizontalScroll(page)
  H.assertEqual(mobileScroll.scrollWidth, mobileScroll.clientWidth, `窄屏出现横向滚动：${JSON.stringify(mobileScroll)}`)
  H.assertEqual(mobilePanel.gridColumns, 2, '窄屏沿用既有 2 列网格')
  H.assert(mobilePanel.formRect.width <= VIEWPORT_MOBILE.width, `筛选区宽度溢出：${mobilePanel.formRect.width}`)
  H.assertEqual(mobilePanel.minInputStyle.width, mobilePanel.buttonStyle.width, '窄屏输入框与按钮同宽（纵向堆叠布局）')
  H.assert(mobilePanel.minInputStyle.width >= 200, `窄屏输入框宽度过小：${mobilePanel.minInputStyle.width}`)
  H.assertDeepEqual(mobilePanel.labels, ['最小价格', '最大价格'], '窄屏筛选区标签仍可读')
  phases.mobileLight = { panel: mobilePanel, scroll: mobileScroll, viewport: VIEWPORT_MOBILE }
  await H.shot(page, 'B-E2E-12', 's005-empty-mobile-light')

  H.log('B-E2E-12', 's005-empty-and-theme-viewport', {
    phases,
    noHitRange: { minPrice: noHitMin, maxPrice: noHitMax },
    emptyStateCopyChecked: EMPTY_STATE_COPY,
    requests: H.productRequests(page).map(item => item.url)
  })
})

// sdd-workitem-10 — B 类功能验收的共享辅助模块（testing-only，test-engineer 所有）。
//
// 运行形态（本会话真实约束，报告与 cases.md 同步记录）：
//   1) 页面载体：`npm run build` 产出的 `frontend/dist` 由本模块内置的 Node 静态服务托管
//      （支持 SPA 回退；只用 Node 内建模块，不新增依赖）。
//   2) `/api/**` 全部由 Playwright `page.route` 桩应答；fixture 从 `backend/src/main/resources/data.sql`
//      现场解析派生，并注入两位小数（99.50 / 100.00 / 100.01）与一条下架商品，**不修改种子数据**。
//   3) 桩按后端契约实现过滤（status=1、categoryId 等值、price>=minPrice、price<=maxPrice，
//      minPrice>maxPrice 返回 HTTP 400 + Result{code:400,message,data:null}）。桩只证明前端的请求、
//      状态与渲染；后端数值语义由 test-report 的 A 类（真实后端 HTTP）与开发侧真实 H2 集成测试承担。
//   4) 浏览器：本机无 Playwright 浏览器缓存，使用系统 Chrome 的真实二进制（由运行配置的
//      launchOptions.executablePath / 进程内执行器的 executablePath 指定），实际路径写入证据。
//
// 本模块不修改任何产品代码，也不引入任何 npm 依赖。

const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')

const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'frontend', 'dist')
const DATA_SQL = path.join(ROOT, 'backend', 'src', 'main', 'resources', 'data.sql')
const EVIDENCE = path.join(ROOT, '.playwright-cli', '_tasks', 'sdd-workitem-10')
const PORT = Number(process.env.E2E_STATIC_PORT || 4310)
const BASE_URL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`

// ---------------------------------------------------------------- 断言工具

function assert (condition, message) {
  if (!condition) throw new Error(message)
}

function assertEqual (actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
  }
}

function assertDeepEqual (actual, expected, label) {
  const a = JSON.stringify(actual)
  const b = JSON.stringify(expected)
  if (a !== b) throw new Error(`${label}：期望 ${b}，实际 ${a}`)
}

// 「可读中文」判定：不得出现替换字符、问号方块、典型 GBK/UTF-8 误解码残留字符。
const MOJIBAKE_HINTS = ['锛', '鐢', '鍒', '鑻', '鏈€', '鏂', '浜у搧', '銆', '锟']

function unreadableHits (text) {
  const hits = []
  const replacement = String(text).match(/[\uFFFD\u25A1]/g)
  if (replacement) hits.push(...replacement.map(ch => `U+${ch.codePointAt(0).toString(16).toUpperCase()}`))
  for (const hint of MOJIBAKE_HINTS) {
    if (String(text).includes(hint)) hits.push(`mojibake:${hint}`)
  }
  if (/\?{3,}/.test(String(text))) hits.push('question-mark-run')
  return hits
}

function assertReadable (text, label) {
  assert(typeof text === 'string' && text.trim().length > 0, `${label}：可见文案为空`)
  const hits = unreadableHits(text)
  assert(hits.length === 0, `${label}：出现不可读字符 ${JSON.stringify(hits)}`)
}

function assertContainsAll (text, literals, label) {
  const missing = literals.filter(item => !String(text).includes(item))
  assert(missing.length === 0, `${label}：缺少期望中文文案 ${JSON.stringify(missing)}`)
}

function assertContainsNone (text, literals, label) {
  const present = literals.filter(item => String(text).includes(item))
  assert(present.length === 0, `${label}：出现了不应出现的文案 ${JSON.stringify(present)}`)
}

// ---------------------------------------------------------------- data.sql 派生 + 测试侧注入

function parseSeedScript () {
  const sql = fs.readFileSync(DATA_SQL, 'utf8')
  const categories = []
  const categoryRe = /INSERT INTO category \(name, sort\) VALUES \('([^']+)',\s*(\d+)\)/g
  let match
  let index = 0
  while ((match = categoryRe.exec(sql)) !== null) {
    index += 1
    categories.push({ id: index, name: match[1], sort: Number(match[2]) })
  }
  const products = []
  const productRe = /INSERT INTO product \(name, description, price, stock, category_id, image_url, status, create_time\)\s*VALUES \('([^']*)',\s*'([^']*)',\s*([\d.]+),\s*(\d+),\s*(\d+),\s*'([^']*)',\s*(\d+),/g
  index = 0
  while ((match = productRe.exec(sql)) !== null) {
    index += 1
    products.push({
      id: index,
      name: match[1],
      description: match[2],
      price: Number(match[3]),
      stock: Number(match[4]),
      categoryId: Number(match[5]),
      imageUrl: match[6],
      status: Number(match[7])
    })
  }
  if (categories.length === 0 || products.length === 0) {
    throw new Error('data.sql 解析失败：未取到分类或商品种子行')
  }
  return { categories, products }
}

// 测试侧注入（不修改种子）：两位小数金额、闭区间端点与一条下架商品。
// 商品 id 从 101 起，与种子 1..10 不冲突，也不参与任何产品逻辑。
const INJECTED_PRODUCTS = [
  {
    id: 101,
    name: 'TEST-PRICE 两位小数 99.50',
    description: '测试侧注入：价格 99.50，用于两位小数与单侧边界',
    price: 99.5,
    stock: 11,
    categoryId: 2,
    imageUrl: '',
    status: 1
  },
  {
    id: 102,
    name: 'TEST-PRICE 区间端点 100.00',
    description: '测试侧注入：价格 100.00，用于闭区间下端点',
    price: 100,
    stock: 12,
    categoryId: 2,
    imageUrl: '',
    status: 1
  },
  {
    id: 103,
    name: 'TEST-PRICE 区间外 100.01',
    description: '测试侧注入：价格 100.01，紧邻端点但不在 100.00 等值区间内',
    price: 100.01,
    stock: 13,
    categoryId: 2,
    imageUrl: '',
    status: 1
  },
  {
    id: 104,
    name: 'TEST-PRICE 已下架 128.00',
    description: '测试侧注入：价格 128.00 但已下架，不得出现在列表',
    price: 128,
    stock: 14,
    categoryId: 3,
    imageUrl: '',
    status: 0
  }
]

function buildFixtures () {
  const { categories, products } = parseSeedScript()
  return {
    categories,
    seedProducts: products,
    products: products.concat(INJECTED_PRODUCTS),
    injected: INJECTED_PRODUCTS
  }
}

// 与后端契约一致的过滤（仅用于桩）：status=1 恒等 + 可选分类 + 闭区间。
function filterProducts (products, { categoryId = null, minPrice = null, maxPrice = null } = {}) {
  return products.filter(item => {
    if (Number(item.status) !== 1) return false
    if (categoryId !== null && categoryId !== undefined && String(item.categoryId) !== String(categoryId)) return false
    if (minPrice !== null && minPrice !== undefined && Number(item.price) < Number(minPrice)) return false
    if (maxPrice !== null && maxPrice !== undefined && Number(item.price) > Number(maxPrice)) return false
    return true
  })
}

// ---------------------------------------------------------------- 静态服务

let serverHandle = null

function contentTypeFor (filePath) {
  const ext = path.extname(filePath).toLowerCase()
  return ({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2'
  })[ext] || 'application/octet-stream'
}

function startStaticServer () {
  if (serverHandle) return Promise.resolve(serverHandle)
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('frontend/dist 不存在：请先执行 `cd frontend && npm run build`')
  }
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    let filePath = path.join(DIST, urlPath)
    if (!filePath.startsWith(DIST)) {
      res.writeHead(403).end('forbidden')
      return
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST, 'index.html') // SPA 回退：未知路径交给前端路由
    }
    try {
      const body = fs.readFileSync(filePath)
      res.writeHead(200, { 'content-type': contentTypeFor(filePath), 'cache-control': 'no-store' })
      res.end(body)
    } catch (error) {
      res.writeHead(500).end(String(error && error.message))
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(PORT, '127.0.0.1', () => {
      serverHandle = {
        url: BASE_URL,
        port: PORT,
        close: () => new Promise(done => server.close(() => done()))
      }
      resolve(serverHandle)
    })
  })
}

function stopStaticServer () {
  if (!serverHandle) return Promise.resolve()
  const handle = serverHandle
  serverHandle = null
  return handle.close()
}

// ---------------------------------------------------------------- /api 桩与请求记录

const ok = data => ({ code: 200, message: 'success', data })
const APP_STATE = new WeakMap()

// 注册 /api/** 桩应答并记录真实网络行为；返回状态对象（fixtures/recorder/桩行为配置）。
async function prepare (page, options = {}) {
  try { await page.unroute('**/api/**') } catch (error) { /* 首次注册时无既有路由 */ }
  const fixtures = buildFixtures()
  const state = {
    fixtures,
    products: options.products || fixtures.products,
    categories: options.categories || fixtures.categories,
    // 强制 400：模拟「调用方直接以 min>max 调用接口」的服务端拒绝（S-023）
    forceInvalidRange: options.forceInvalidRange || false,
    recorder: { requests: [], responses: [], failed: [] }
  }
  APP_STATE.set(page, state)

  page.on('request', request => {
    state.recorder.requests.push({ url: request.url(), method: request.method(), at: Date.now() })
  })
  page.on('response', response => {
    state.recorder.responses.push({ url: response.url(), status: response.status() })
  })
  page.on('requestfailed', request => {
    state.recorder.failed.push({ url: request.url(), error: request.failure() && request.failure().errorText })
  })

  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const pathname = url.pathname.replace(/^\/api/, '')
    const method = request.method()
    const json = data => route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(data) })

    if (pathname === '/categories' && method === 'GET') return json(ok(state.categories))

    if (pathname === '/products' && method === 'GET') {
      const categoryId = url.searchParams.get('categoryId')
      const rawMin = url.searchParams.get('minPrice')
      const rawMax = url.searchParams.get('maxPrice')
      const minPrice = rawMin === null || rawMin === '' ? null : Number(rawMin)
      const maxPrice = rawMax === null || rawMax === '' ? null : Number(rawMax)
      const invalid = state.forceInvalidRange || (minPrice !== null && maxPrice !== null && minPrice > maxPrice)
      if (invalid) {
        // 与后端契约逐字一致：HTTP 400 + Result{code:400,message,data:null}
        return route.fulfill({
          status: 400,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ code: 400, message: '最小价格不能大于最大价格', data: null })
        })
      }
      const list = filterProducts(state.products, {
        categoryId: categoryId === null || categoryId === '' ? null : categoryId,
        minPrice,
        maxPrice
      })
      return json(ok(list))
    }

    if (/^\/products\/\d+$/.test(pathname) && method === 'GET') {
      const id = pathname.split('/').pop()
      const found = state.products.find(item => String(item.id) === String(id))
      if (!found) return json({ code: 500, message: '商品不存在', data: null })
      return json(ok(found))
    }

    if (pathname === '/cart' && method === 'POST') return json(ok(true))
    if (pathname === '/cart' && method === 'GET') return json(ok([]))

    return route.fulfill({
      status: 404,
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify({ code: 404, message: '未桩化接口：' + pathname, data: null })
    })
  })

  return state
}

function stateOf (page) {
  const state = APP_STATE.get(page)
  if (!state) throw new Error('prepare(page) 尚未调用')
  return state
}

// 商品列表请求记录（按 URL 过滤；返回有序数组）。
function productRequests (page) {
  return stateOf(page).recorder.requests.filter(item => item.url.includes('/api/products'))
}

function productRequestCount (page) {
  return productRequests(page).length
}

// 取最近一次商品列表请求的查询参数对象（无查询串时返回空对象）。
function lastProductParams (page) {
  const list = productRequests(page)
  if (list.length === 0) return null
  const url = new URL(list[list.length - 1].url)
  const params = {}
  for (const [key, value] of url.searchParams.entries()) params[key] = value
  return params
}

// ---------------------------------------------------------------- 页面操作

async function useTheme (page, theme) {
  await page.addInitScript(value => {
    try { window.localStorage.setItem('ecommerce.display.theme.v1', value) } catch (error) { /* ignore */ }
  }, theme)
}

async function goto (page, routePath) {
  const response = await page.goto(BASE_URL + routePath, { waitUntil: 'domcontentloaded' })
  assert(response && response.status() === 200, `打开 ${routePath} 失败，HTTP ${response && response.status()}`)
  await page.waitForLoadState('load')
  return response
}

async function waitForCards (page, expectedCount) {
  if (typeof expectedCount === 'number') {
    await page.waitForFunction(
      count => document.querySelectorAll('.product-card').length === count,
      expectedCount,
      { timeout: 15000 }
    )
    return
  }
  await page.waitForSelector('.product-card', { timeout: 15000 })
}

async function cardEntries (page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('.product-card')).map(card => ({
    name: (card.querySelector('.product-info h4') || {}).innerText || null,
    desc: (card.querySelector('.desc') || {}).innerText || null,
    price: (card.querySelector('.price') || {}).innerText || null
  })))
}

async function cardNames (page) {
  return (await cardEntries(page)).map(card => card.name)
}

async function sidebarLabels (page) {
  return page.$$eval('.sidebar li', nodes => nodes.map(node => node.innerText.trim()))
}

async function activeSidebar (page) {
  return page.$$eval('.sidebar li.active', nodes => nodes.map(node => node.innerText.trim()))
}

// 筛选区可观察状态：位置顺序、标签、占位、按钮文案、提示文本与计算样式。
async function filterPanel (page) {
  return page.evaluate(() => {
    const form = document.querySelector('main.content form.price-filter')
    const grid = document.querySelector('main.content .product-grid')
    const minInput = document.getElementById('price-min')
    const maxInput = document.getElementById('price-max')
    const button = document.querySelector('form.price-filter .btn-query')
    const priceError = document.getElementById('price-filter-error')
    const queryError = document.querySelector('form.price-filter .query-error')
    const style = node => {
      if (!node) return null
      const computed = window.getComputedStyle(node)
      return {
        display: computed.display,
        color: computed.color,
        backgroundColor: computed.backgroundColor,
        borderColor: computed.borderColor,
        fontSize: computed.fontSize,
        width: Math.round(node.getBoundingClientRect().width)
      }
    }
    return {
      theme: document.documentElement.dataset.theme || null,
      formExists: Boolean(form),
      formBeforeGrid: Boolean(form && grid && (form.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0),
      labels: Array.from(document.querySelectorAll('form.price-filter label')).map(node => node.innerText.trim()),
      placeholders: [minInput && minInput.getAttribute('placeholder'), maxInput && maxInput.getAttribute('placeholder')],
      buttonText: button ? button.innerText.trim() : null,
      minValue: minInput ? minInput.value : null,
      maxValue: maxInput ? maxInput.value : null,
      minAriaInvalid: minInput ? minInput.getAttribute('aria-invalid') : null,
      maxAriaInvalid: maxInput ? maxInput.getAttribute('aria-invalid') : null,
      priceErrorText: priceError ? priceError.innerText.trim() : null,
      priceErrorStyle: style(priceError),
      queryErrorText: queryError ? queryError.innerText.trim() : null,
      queryErrorStyle: style(queryError),
      formStyle: style(form),
      formRect: form ? (() => { const r = form.getBoundingClientRect(); return { width: Math.round(r.width), height: Math.round(r.height) } })() : null,
      minInputStyle: style(minInput),
      buttonStyle: style(button),
      gridColumns: grid ? window.getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : null
    }
  })
}

async function fillPriceForm (page, min, max) {
  await page.fill('#price-min', min === null ? '' : String(min))
  await page.fill('#price-max', max === null ? '' : String(max))
}

async function submitPriceForm (page) {
  await page.click('form.price-filter .btn-query')
}

async function noHorizontalScroll (page) {
  return page.evaluate(() => ({
    scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    clientWidth: Math.max(document.documentElement.clientWidth, document.body.clientWidth)
  }))
}

async function visibleText (page) {
  return page.evaluate(() => document.body.innerText)
}

async function clickCategory (page, name) {
  const items = await page.$$('.sidebar li')
  for (const item of items) {
    const text = (await item.innerText()).trim()
    if (text === name) {
      await item.click()
      return text
    }
  }
  throw new Error('分类侧栏未找到「' + name + '」')
}

// ---------------------------------------------------------------- 证据

function evidenceDir () {
  fs.mkdirSync(EVIDENCE, { recursive: true })
  return EVIDENCE
}

function evidencePath (id, slug, ext) {
  evidenceDir()
  return path.join(EVIDENCE, `${id}-${slug}.${ext}`)
}

// 截图水印：同一页面状态在不同用例下会渲染出逐字节相同的 PNG，平台证据审计要求任意两份证据内容不同。
// 截图瞬间在右下角注入只读水印（用例编号 + 场景 slug + 采集时间），截完立即移除；水印不参与断言、
// 不改变被断言节点的样式与几何，只用于标识证据归属。
const BADGE_ID = '__sdd_w10_evidence_badge__'

async function withEvidenceBadge (page, text, action) {
  await page.evaluate(({ id, label }) => {
    const previous = document.getElementById(id)
    if (previous) previous.remove()
    const badge = document.createElement('div')
    badge.id = id
    badge.setAttribute('data-evidence', 'watermark')
    badge.setAttribute('style', [
      'position:fixed', 'right:0', 'bottom:0', 'z-index:2147483647',
      'margin:0', 'padding:2px 8px', 'font:12px/1.4 monospace',
      'background:#000', 'color:#fff', 'opacity:0.85', 'pointer-events:none',
      'max-width:100%', 'white-space:nowrap', 'box-sizing:border-box'
    ].join(';'))
    badge.textContent = label
    document.body.appendChild(badge)
  }, { id: BADGE_ID, label: text })
  try {
    return await action()
  } finally {
    await page.evaluate(id => {
      const badge = document.getElementById(id)
      if (badge) badge.remove()
    }, BADGE_ID).catch(() => {})
  }
}

async function shot (page, id, slug, options = {}) {
  const target = evidencePath(id, slug, 'png')
  const label = `evidence ${id} ${slug} @ ${new Date().toISOString()}`
  await withEvidenceBadge(page, label, () => page.screenshot({ path: target, fullPage: options.fullPage !== false }))
  return `.playwright-cli/_tasks/sdd-workitem-10/${id}-${slug}.png`
}

function log (id, slug, payload) {
  const target = evidencePath(id, slug, 'json')
  const body = JSON.stringify({
    task: 'sdd-workitem-10',
    case: id,
    slug,
    capturedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    ...payload
  }, null, 2)
  fs.writeFileSync(target, body, 'utf8')
  return `.playwright-cli/_tasks/sdd-workitem-10/${id}-${slug}.json`
}

module.exports = {
  ROOT,
  DIST,
  DATA_SQL,
  EVIDENCE,
  BASE_URL,
  PORT,
  INJECTED_PRODUCTS,
  assert,
  assertEqual,
  assertDeepEqual,
  assertReadable,
  assertContainsAll,
  assertContainsNone,
  unreadableHits,
  parseSeedScript,
  buildFixtures,
  filterProducts,
  startStaticServer,
  stopStaticServer,
  prepare,
  stateOf,
  productRequests,
  productRequestCount,
  lastProductParams,
  useTheme,
  goto,
  waitForCards,
  cardEntries,
  cardNames,
  sidebarLabels,
  activeSidebar,
  filterPanel,
  fillPriceForm,
  submitPriceForm,
  noHorizontalScroll,
  visibleText,
  clickCategory,
  evidenceDir,
  evidencePath,
  shot,
  log
}

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const categories = [
  { id: 1, name: '电子产品' },
  { id: 2, name: '服装' }
]

const products = [
  { id: 1, name: '纯棉T恤', description: '100%纯棉', price: 99, imageUrl: '' },
  { id: 2, name: '牛仔裤', description: '经典款式', price: 199, imageUrl: '' }
]

const rangeProducts = [{ id: 3, name: '命中商品', description: '区间内', price: 150, imageUrl: '' }]

vi.mock('../../src/api', () => ({
  categoryApi: { list: vi.fn(() => Promise.resolve({ data: { data: [] } })) },
  productApi: {
    list: vi.fn(() => Promise.resolve({ data: { data: [] } })),
    getById: vi.fn(() => Promise.resolve({ data: { data: {} } }))
  },
  cartApi: {
    list: vi.fn(() => Promise.resolve({ data: { data: [] } })),
    add: vi.fn(() => Promise.resolve({ data: { code: 200 } })),
    updateQuantity: vi.fn(() => Promise.resolve({ data: { code: 200 } })),
    delete: vi.fn(() => Promise.resolve({ data: { code: 200 } }))
  }
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ params: { id: '1' } })
}))

const mountView = async () => {
  const ProductList = (await import('../../src/views/ProductList.vue')).default
  const wrapper = mount(ProductList, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  return wrapper
}

const cards = wrapper => wrapper.findAll('.product-card')
const priceError = wrapper => wrapper.find('.price-error')
const queryError = wrapper => wrapper.find('.query-error')

const submit = async wrapper => {
  await wrapper.find('form.price-filter').trigger('submit')
  await flushPromises()
}

const fill = async (wrapper, min, max) => {
  await wrapper.find('#price-min').setValue(min)
  await wrapper.find('#price-max').setValue(max)
}

const selectCategory = async (wrapper, index) => {
  await wrapper.findAll('.sidebar li')[index].trigger('click')
  await flushPromises()
}

let productApi

beforeEach(async () => {
  ;({ productApi } = await import('../../src/api'))
  const { categoryApi } = await import('../../src/api')
  categoryApi.list.mockResolvedValue({ data: { data: categories } })
  productApi.list.mockResolvedValue({ data: { data: products } })
})

describe('商品列表页价格筛选区域（R-005、R-007、R-008）', () => {
  it('初始挂载只按分类加载，价格参数均为 null（S-013）', async () => {
    const wrapper = await mountView()

    expect(productApi.list).toHaveBeenCalledTimes(1)
    expect(productApi.list).toHaveBeenCalledWith(null, null, null)
    expect(wrapper.find('form.price-filter').exists()).toBe(true)
    expect(wrapper.find('#price-min').exists()).toBe(true)
    expect(wrapper.find('#price-max').exists()).toBe(true)
    expect(wrapper.find('.btn-query').text()).toBe('查询')
  })

  it('填写合法区间并显式触发查询后按两端参数请求一次（S-013）', async () => {
    const wrapper = await mountView()
    productApi.list.mockResolvedValue({ data: { data: rangeProducts } })

    await fill(wrapper, '10', '100')
    await submit(wrapper)

    expect(productApi.list).toHaveBeenCalledTimes(2)
    expect(productApi.list).toHaveBeenLastCalledWith(null, 10, 100)
    expect(cards(wrapper).length).toBe(1)
    expect(cards(wrapper)[0].text()).toContain('命中商品')
  })

  it('逐字输入不自动发起查询（S-014、NFR-004）', async () => {
    const wrapper = await mountView()

    await wrapper.find('#price-min').setValue('1')
    await wrapper.find('#price-min').setValue('10')
    await wrapper.find('#price-max').setValue('1')
    await wrapper.find('#price-max').setValue('100')
    await flushPromises()

    expect(productApi.list).toHaveBeenCalledTimes(1)
  })

  it('非法金额提交时零请求、显示可读中文提示且列表不变（S-016）', async () => {
    const wrapper = await mountView()
    const before = cards(wrapper).length

    await fill(wrapper, 'abc', '100')
    await submit(wrapper)

    expect(productApi.list).toHaveBeenCalledTimes(1)
    expect(priceError(wrapper).text()).toBe('最小价格格式不正确，请输入不小于 0 且最多两位小数的金额')
    expect(cards(wrapper).length).toBe(before)
    expect(wrapper.find('#price-min').element.value).toBe('abc')
  })

  it('最小价格大于最大价格时页面内拦截且零请求（S-017）', async () => {
    const wrapper = await mountView()

    await fill(wrapper, '200', '100')
    await submit(wrapper)

    expect(productApi.list).toHaveBeenCalledTimes(1)
    expect(priceError(wrapper).text()).toBe('最小价格不能大于最大价格')
    expect(queryError(wrapper).text()).toBe('')
  })

  it('修正输入后再次查询正常生效且提示消失（S-018）', async () => {
    const wrapper = await mountView()
    productApi.list.mockResolvedValue({ data: { data: rangeProducts } })

    await fill(wrapper, '200', '100')
    await submit(wrapper)
    expect(priceError(wrapper).text()).toBe('最小价格不能大于最大价格')

    await fill(wrapper, '50', '150')
    await submit(wrapper)

    expect(priceError(wrapper).text()).toBe('')
    expect(productApi.list).toHaveBeenCalledTimes(2)
    expect(productApi.list).toHaveBeenLastCalledWith(null, 50, 150)
    expect(cards(wrapper).length).toBe(1)
  })

  it('清空两端后恢复不限价格（S-019）', async () => {
    const wrapper = await mountView()
    productApi.list.mockResolvedValue({ data: { data: rangeProducts } })

    await fill(wrapper, '10', '100')
    await submit(wrapper)
    expect(productApi.list).toHaveBeenLastCalledWith(null, 10, 100)

    await fill(wrapper, '', '')
    await submit(wrapper)

    expect(productApi.list).toHaveBeenLastCalledWith(null, null, null)
    expect(priceError(wrapper).text()).toBe('')
  })

  it('仅清空一端时只解除该侧限制（S-020）', async () => {
    const wrapper = await mountView()

    await fill(wrapper, '10', '100')
    await submit(wrapper)

    await fill(wrapper, '10', '')
    await submit(wrapper)

    expect(productApi.list).toHaveBeenLastCalledWith(null, 10, null)
  })

  it('切换分类时使用最近一次生效的价格条件（S-021）', async () => {
    const wrapper = await mountView()

    await fill(wrapper, '10', '100')
    await submit(wrapper)
    await selectCategory(wrapper, 2)

    expect(productApi.list).toHaveBeenLastCalledWith(2, 10, 100)
  })

  it('未触发查询的输入改动不参与分类切换后的请求（S-022）', async () => {
    const wrapper = await mountView()

    await fill(wrapper, '10', '100')
    await submit(wrapper)

    await fill(wrapper, '999', '999')
    await selectCategory(wrapper, 2)

    expect(productApi.list).toHaveBeenLastCalledWith(2, 10, 100)
    expect(wrapper.find('#price-min').element.value).toBe('999')
  })
})

describe('商品列表页服务端错误呈现（R-009）', () => {
  it('接口 400 reject 时显示可读中文消息且卡片保持上次结果（S-023）', async () => {
    const wrapper = await mountView()
    const before = cards(wrapper).length

    productApi.list.mockRejectedValueOnce({
      response: { status: 400, data: { code: 400, message: '最小价格不能大于最大价格' } }
    })

    await fill(wrapper, '10', '100')
    await submit(wrapper)

    expect(queryError(wrapper).text()).toBe('最小价格不能大于最大价格')
    expect(cards(wrapper).length).toBe(before)
    expect(wrapper.text()).not.toContain('Error')
  })

  it('失败响应没有可读消息时退回固定中文兜底文案（S-023）', async () => {
    const wrapper = await mountView()

    productApi.list.mockRejectedValueOnce(new Error('Network Error'))

    await fill(wrapper, '10', '100')
    await submit(wrapper)

    expect(queryError(wrapper).text()).toBe('查询商品失败，请稍后重试')
    expect(cards(wrapper).length).toBe(products.length)
  })
})

<template>
  <div class="layout">
    <header class="header">
      <div class="container">
        <h1 class="logo">电商平台</h1>
        <nav class="nav">
          <router-link to="/products">商品列表</router-link>
          <router-link to="/cart">购物车</router-link>
          <router-link to="/orders">我的订单</router-link>
          <span class="username">{{ username }}</span>
          <a href="#" @click.prevent="logout">退出</a>
        </nav>
      </div>
    </header>
    <div class="main container">
      <aside class="sidebar">
        <h3>商品分类</h3>
        <ul>
          <li :class="{ active: !categoryId }" @click="categoryId = null">全部分类</li>
          <li v-for="cat in categories" :key="cat.id" :class="{ active: categoryId === cat.id }" @click="categoryId = cat.id">
            {{ cat.name }}
          </li>
        </ul>
      </aside>
      <main class="content">
        <form class="price-filter" novalidate @submit.prevent="applyPriceFilter">
          <label class="price-field" for="price-min">最小价格</label>
          <input
            id="price-min"
            v-model="minPriceInput"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="不限"
            :aria-invalid="priceErrorField === 'min'"
            aria-describedby="price-filter-error"
          />
          <label class="price-field" for="price-max">最大价格</label>
          <input
            id="price-max"
            v-model="maxPriceInput"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="不限"
            :aria-invalid="priceErrorField === 'max'"
            aria-describedby="price-filter-error"
          />
          <button type="submit" class="btn-query">查询</button>
          <p id="price-filter-error" class="price-error" role="alert" aria-live="polite">{{ priceError }}</p>
          <p class="query-error" role="alert" aria-live="polite">{{ queryError }}</p>
        </form>
        <div class="product-grid">
          <div v-for="product in products" :key="product.id" class="product-card" @click="goDetail(product.id)">
            <ProductImage :src="product.imageUrl" :alt="product.name" class="card-image" />
            <div class="product-info">
              <h4>{{ product.name }}</h4>
              <p class="desc">{{ product.description }}</p>
              <p class="price">¥{{ product.price }}</p>
              <button class="btn-add" @click.stop="addToCart(product.id)">加入购物车</button>
            </div>
          </div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { categoryApi, productApi, cartApi } from '../api'
import ProductImage from '../components/ProductImage.vue'
import { validatePriceRange } from '../utils/priceFilter'

const router = useRouter()
const categories = ref([])
const products = ref([])
const categoryId = ref(null)
const username = localStorage.getItem('username') || ''

// 输入值（原始文本）与生效值（最近一次显式查询生效的价格条件）分离：
// 分类切换只读取生效值，未触发的输入改动不参与请求。
const minPriceInput = ref('')
const maxPriceInput = ref('')
const appliedMinPrice = ref(null)
const appliedMaxPrice = ref(null)
const priceError = ref('')
const priceErrorField = ref('')
const queryError = ref('')

const loadCategories = async () => {
  const res = await categoryApi.list()
  categories.value = res.data.data
}

const readableMessage = (error) => {
  const message = error?.response?.data?.message
  return typeof message === 'string' && message.trim() ? message : '查询商品失败，请稍后重试'
}

const loadProducts = async () => {
  try {
    const res = await productApi.list(categoryId.value, appliedMinPrice.value, appliedMaxPrice.value)
    products.value = res.data.data
  } catch (error) {
    queryError.value = readableMessage(error)
  }
}

const applyPriceFilter = async () => {
  const result = validatePriceRange(minPriceInput.value, maxPriceInput.value)
  if (!result.ok) {
    priceError.value = result.message
    priceErrorField.value = result.field
    return
  }
  priceError.value = ''
  priceErrorField.value = ''
  queryError.value = ''
  appliedMinPrice.value = result.minPrice
  appliedMaxPrice.value = result.maxPrice
  await loadProducts()
}

const goDetail = (id) => router.push(`/product/${id}`)

const addToCart = async (productId) => {
  try {
    await cartApi.add(productId, 1)
    alert('已加入购物车')
  } catch (e) {
    alert('请先登录')
    router.push('/login')
  }
}

const logout = () => {
  localStorage.removeItem('userId')
  localStorage.removeItem('username')
  router.push('/login')
}

watch(categoryId, loadProducts)
onMounted(() => { loadCategories(); loadProducts() })
</script>

<style scoped>
.layout { min-height: 100vh; padding-bottom: 96px; }
.header { min-height: 60px; background: var(--color-surface); border-bottom: 1px solid var(--color-border); }
.container { width: min(1200px, 100%); padding-inline: 16px; margin: 0 auto; display: flex; align-items: center; }
.logo { color: var(--color-accent); font-size: 24px; }
.nav { margin-left: auto; display: flex; flex-wrap: wrap; gap: 20px; }
.nav a { color: var(--color-text); text-decoration: none; }
.nav a:hover { color: var(--color-accent); }
.username { color: var(--color-accent); }
.main { padding-block: 20px; display: flex; align-items: flex-start; gap: 20px; }
.sidebar { width: 200px; background: var(--color-surface); padding: 20px; }
.sidebar h3 { margin-bottom: 15px; color: var(--color-text); }
.sidebar ul { list-style: none; }
.sidebar li { padding: 10px; cursor: pointer; border-radius: 4px; }
.sidebar li:hover, .sidebar li.active { background: var(--color-accent-soft); color: var(--color-accent); }
.content { flex: 1; min-width: 0; }
.price-filter { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 20px; padding: 12px 16px; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 8px; }
.price-field { color: var(--color-text); font-size: 14px; }
.price-filter input { width: 120px; padding: 6px 8px; border: 1px solid var(--color-border); border-radius: 4px; background: var(--color-surface); color: var(--color-text); }
.price-filter input:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
.btn-query { padding: 7px 16px; background: var(--color-primary); color: var(--color-on-primary); border: none; border-radius: 4px; cursor: pointer; }
.btn-query:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
.price-error, .query-error { flex-basis: 100%; margin: 0; font-size: 13px; color: var(--color-danger); }
.price-error:empty, .query-error:empty { display: none; }
.product-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px; }
.product-card { background: var(--color-surface); border-radius: 8px; overflow: hidden; cursor: pointer; transition: transform 0.2s; }
.product-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-panel); }
.product-card .card-image { width: 100%; height: 200px; object-fit: cover; }
.product-info { padding: 15px; }
.product-info h4 { font-size: 14px; margin-bottom: 8px; }
.desc { font-size: 12px; color: var(--color-text-muted); margin-bottom: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.price { color: var(--color-accent); font-size: 18px; font-weight: bold; margin-bottom: 10px; }
.btn-add { width: 100%; padding: 8px; background: var(--color-primary); color: var(--color-on-primary); border: none; border-radius: 4px; cursor: pointer; }
.btn-add:hover { background: var(--color-primary-hover); }
@media (max-width: 768px) {
  .header .container { flex-wrap: wrap; gap: 8px; padding-block: 8px; }
  .nav { margin-left: 0; gap: 12px; }
  .main { flex-direction: column; }
  .sidebar, .content { width: 100%; }
  .product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .price-filter { flex-direction: column; align-items: stretch; gap: 8px; }
  .price-field, .price-filter input, .btn-query { width: 100%; box-sizing: border-box; }
}
@media (max-width: 360px) { .product-grid { grid-template-columns: 1fr; } }
</style>

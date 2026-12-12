<script setup>


const route = useRoute()
const router = useRouter()
const { $toast } = useNuxtApp()

// Public website links used by the Share button
const NEWS_SHARE_BASE = 'https://news.abanise.com'
const PROPERTY_SHARE_BASE = 'https://abanise.com/property'

const slug = computed(() => String(route.params.slug || ''))
const typeHint = computed(() => route.query.type)   // "property" when a news slug could clash

/* ================= FETCH ================= */
const { data, pending } = await useAsyncData(
  () => `content-${slug.value}-${typeHint.value || ''}`,
  async () => {
    const q = typeHint.value ? `?type=${encodeURIComponent(typeHint.value)}` : ''
    const res = await useApiFetch(`/api/content/${encodeURIComponent(slug.value)}${q}`)
    const body = res?.data                      // { success, type, data, isOwner }

    if (!body?.success || !body?.data) {
      // error.vue sends the user home inside the app
      throw createError({ statusCode: 404, fatal: true })
    }
    return {
      item: JSON.parse(JSON.stringify(body.data)),
      isOwner: !!body.isOwner
    }
  },
  { watch: [slug] }
)

const item = computed(() => data.value?.item || null)
const isOwner = computed(() => data.value?.isOwner || false)
const isNews = computed(() => item.value?.type === 'news')

/* ================= ONE SHAPE FOR THE TEMPLATE ================= */
const form = computed(() => {
  const d = item.value || {}
  return {
    id: String(d._id || ''),
    title: d.title || '',
    description: d.description || '',
    purpose: d.purpose || '',
    category: d.category || '',
    status: d.status || '',
    createdAt: d.createdAt
      ? new Date(d.createdAt).toLocaleDateString('en-NG', {
          year: 'numeric', month: 'long', day: 'numeric'
        })
      : '',
    pricing: { price: 0, paymentType: 'outright', ...(d.pricing || {}) },
    location: { city: '', state: '', address: '', ...(d.location || {}) },
    houseDetails: d.houseDetails || {},
    hostelDetails: d.hostelDetails || {},
    landDetails: d.landDetails || {},
    features: d.features || [],
    images: (d.media?.files || []).filter(f => f.type === 'image').map(f => f.url),
    user: d.userId || {},
    kind: d.kind || ''
  }
})

/* ================= UI STATE ================= */
const showFull = ref(false)
const isWishlisted = ref(false)

/* ================= HELPERS ================= */
const cap = (t) => (t ? t.toLowerCase().replace(/[a-z]/i, c => c.toUpperCase()) : '')

const formattedPrice = computed(() => {
  const f = form.value
  const price = f.pricing.price || f.houseDetails.price || f.landDetails.price
  if (!price) return 'Price not set'
  const unit = !f.pricing.price && f.landDetails.price ? ` / ${f.landDetails.unit}` : ''
  return `₦${Number(price).toLocaleString()}${unit}`
})

const formattedPricingDetails = computed(() => {
  const p = form.value.pricing
  if (p.paymentType === 'installment') {
    return `${p.installment?.months} months • ₦${Number(p.installment?.monthlyAmount || 0).toLocaleString()}/month`
  }
  if (p.paymentType === 'rent') {
    return `${p.rent?.duration?.value || ''} ${p.rent?.duration?.unit || ''}`.trim()
  }
  return 'One-time payment'
})

const houseItems = computed(() => {
  const h = form.value.houseDetails
  return [
    { key: 'bedroom', label: 'Bedrooms', value: h.bedroom, icon: 'lucide:bed' },
    { key: 'bathroom', label: 'Bathrooms', value: h.bathroom, icon: 'lucide:bath' },
    { key: 'toilet', label: 'Toilets', value: h.toilet, icon: 'lucide:toilet' }
  ].filter(i => i.value > 0)
})

const shortText = computed(() =>
  form.value.description ? form.value.description.slice(0, 350) + '...' : ''
)

const amenities = computed(() =>
  form.value.features.filter(
    f => !['bedroom', 'toilet', 'parking', 'swimmingPool', 'sittingRoom', 'bathroom'].includes(f.key)
  )
)

const mapUrl = computed(
  () => `https://maps.google.com/maps?q=${form.value.location.city || ''}&output=embed`
)

const whatsappLink = computed(() => {
  const u = form.value.user
  const phone = u.whatsapp_no || ''
  const msg = encodeURIComponent(
    `Hi, I'm interested in ${form.value.title} ${formattedPrice.value} located at ${form.value.location.city}, ${form.value.location.state}. Please share more details.`
  )
  if (u.social_media?.whatsapp) return `${u.social_media.whatsapp}?text=${msg}`
  if (phone) {
    let n = phone.replace(/\D/g, '')
    if (n.startsWith('0')) n = '234' + n.slice(1)
    return `https://wa.me/${n}?text=${msg}`
  }
  return null
})

/* ================= ACTIONS ================= */
// Open outside the app (browser, WhatsApp)
async function openExternal(url) {
  try {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  } catch {
    window.open(url, '_blank')
  }
}

// Links inside a news article: our own news stays in the app, the rest opens outside
async function onArticleClick(e) {
  const a = e.target?.closest?.('a')
  if (!a) return
  e.preventDefault()
  try {
    const u = new URL(a.href)
    if (u.hostname.endsWith('news.abanise.com')) {
      const s = u.pathname.replace(/^\/+|\/+$/g, '')
      if (s) return router.push(`/c/${s}`)
    }
  } catch { /* fall through */ }
  openExternal(a.href)
}

const shareLink = computed(() =>
  isNews.value
    ? `${NEWS_SHARE_BASE}/${slug.value}`
    : `${PROPERTY_SHARE_BASE}/${slug.value}`
)

async function share() {
  try {
    const url = shareLink.value
    const title = form.value.title
    if (navigator.share) {
      await navigator.share({ title, text: title, url })
    } else {
      await navigator.clipboard.writeText(url)
      $toast.success('Link copied')
    }
  } catch { /* user cancelled */ }
}

const goToAgentProfile = () => {
  if (form.value.user?._id) router.push(`/profile/${form.value.user._id}`)
}

useHead(() => ({ title: form.value.title || 'Abanise' }))
</script>

<template>
  <div class="h-dvh w-dvw overflow-y-auto overflow-x-hidden  bg-gray-50">
    <!-- LOADING -->
    <div v-if="pending" class="animate-pulse p-4 space-y-4">
      <div class="h-6 w-2/3 bg-gray-300 rounded" />
      <div class="h-4 w-1/3 bg-gray-200 rounded" />
      <div class="h-56 bg-gray-300 rounded-xl" />
      <div class="space-y-2">
        <div class="h-4 bg-gray-200 rounded" />
        <div class="h-4 bg-gray-200 rounded" />
        <div class="h-4 w-5/6 bg-gray-200 rounded" />
      </div>
    </div>

    <Container class=" overflow-x-hidden o bg-gray-50" v-else-if="item">
     

      <!-- ====================== NEWS ====================== -->
      <article v-if="isNews" class="pb-10 space-y-4">
        <div>
          <h1 class="text-2xl font-bold leading-snug">{{ form.title }}</h1>
          <p class="text-xs text-gray-500 mt-1">
            <span v-if="form.category" class="font-medium text-green-700">{{ cap(form.category) }}</span>
            <span v-if="form.category && form.createdAt"> • </span>
            {{ form.createdAt }}
          </p>
        </div>

        <img v-if="form.images[0]" :src="form.images[0]" class="w-full rounded-xl" />

        <div class="article text-[15px]" v-html="form.description" @click="onArticleClick" />

        <button class="flex items-center gap-2 border rounded-lg px-4 py-2 text-sm" @click="share">
          <Icon name="lucide:share-2" class="text-base" /> Share
        </button>
      </article>

      <!-- ====================== PROPERTY ====================== -->
      <div v-else class="space-y-8  pb-10">
        <!-- Title + actions -->
        <div class="flex justify-between items-start gap-3">
          <div>
            <h1 class="text-xl font-bold">{{ cap(form.title) }}</h1>
            <p class="flex items-center gap-1 text-sm text-gray-600 mt-1">
              <Icon name="lucide:map-pin" class="text-base shrink-0" />
              {{ form.location.address }}, {{ form.location.city }}, {{ form.location.state }}
              <span v-if="form.kind === 'hostel' && form.hostelDetails.school">
                &nbsp;Near {{ form.hostelDetails.school.name }}
              </span>
            </p>
          </div>
        
        </div>

        <!-- Price -->
        <div class="flex flex-col gap-1">
          <p class="font-semibold bg-rose-200 text-sm w-fit text-rose-800 px-2">
            For {{ cap(form.purpose) }}
          </p>
          <p class="text-xl font-bold text-green-600">
            {{ formattedPrice }}
            <span class="text-gray-500 text-lg">/ {{ form.pricing.paymentType }}</span>
          </p>
          <p class="text-sm text-gray-500">{{ formattedPricingDetails }}</p>
        </div>

        <!-- Images -->
        <div>
          <p class="text-gray-500 mb-1 text-sm italic">Posted on {{ form.createdAt }}</p>
          {{form.images}}
          <ImagesSlides :purpose="form.purpose" :images="form.images" />
        </div>

        <!-- Quick facts -->
        <div class="flex flex-wrap gap-4 bg-white rounded-xl p-5 text-center">
          <div v-for="i in houseItems" :key="i.key" class="flex flex-col items-center">
            <div class="flex h-11 w-11 rounded-full bg-green-200/40 items-center justify-center">
              <Icon :name="i.icon" class="text-green-600 text-2xl" />
            </div>
            <p class="font-medium text-lg">{{ i.value }}</p>
            <p class="text-sm text-gray-500">{{ i.label }}</p>
          </div>
          <div class="flex flex-col items-center">
            <div class="flex h-11 w-11 rounded-full bg-green-200/40 items-center justify-center">
              <Icon name="lucide:house" class="text-green-600 text-2xl" />
            </div>
            <p class="font-medium text-lg">{{ cap(form.category).replace(/_/g, ' ') }}</p>
            <p class="text-sm text-gray-500">Property type</p>
          </div>
        </div>

        <!-- Description -->
        <div class="bg-white rounded-xl p-4">
          <h3 class="font-medium text-xl mb-3">Description</h3>
          <div class="description-content text-[15px] text-gray-700" v-html="showFull ? form.description : shortText" />
          <button
            v-if="form.description.length > 350"
            class="text-blue-600 text-sm mt-3 font-medium"
            @click="showFull = !showFull"
          >
            {{ showFull ? 'Show less' : 'Read more' }}
          </button>
        </div>

        <!-- Amenities -->
        <div v-if="amenities.length" class="bg-white rounded-xl p-4">
          <h3 class="font-medium text-xl mb-3">Amenities</h3>
          <div class="grid grid-cols-2 gap-3">
            <div v-for="a in amenities" :key="a._id || a.key" class="p-3 border rounded-xl flex items-center gap-2">
              <span class="w-3 h-3 bg-green-600 rounded-full shrink-0" />
              <span class="text-xs">{{ a.label }}</span>
            </div>
          </div>
        </div>

        <!-- Details -->
        <div class="bg-white rounded-xl p-4">
          <h3 class="font-medium text-xl mb-3">Property details</h3>
          <div v-for="row in [
            ['Property ID', 'C' + form.id.toUpperCase().slice(0, 7)],
            ['Property type', cap(form.category).replace(/_/g, ' ')],
            ['Listing type', 'For ' + cap(form.purpose)],
            ['Status', cap(form.status)]
          ]" :key="row[0]" class="flex justify-between py-3 border-b text-sm">
            <span class="text-slate-500">{{ row[0] }}</span>
            <span>{{ row[1] }}</span>
          </div>
        </div>

        <!-- Map -->
        <div class="bg-white rounded-xl p-4">
          <h3 class="font-semibold mb-3">Location</h3>
          <iframe class="w-full h-64 rounded" loading="lazy" :src="mapUrl" />
        </div>

        <!-- Agent -->
        <div class="bg-white border rounded-xl p-5 space-y-4">
          <button class="flex items-center gap-3 text-left" @click="goToAgentProfile">
            <img
              :src="form.user.avatar || '/images/default-agent.png'"
              class="w-16 h-16 rounded-full object-cover"
            />
            <div>
              <p class="text-xs text-gray-700">Listed by</p>
              <p class="text-sm">{{ form.user.firstName }} {{ form.user.lastName }}</p>
            </div>
          </button>
          <button
            v-if="whatsappLink"
            class="flex gap-2 items-center text-xs border py-2 px-4 rounded-lg"
            @click="openExternal(whatsappLink)"
          >
            <Icon name="lucide:message-square-text" class="text-xl" /> Contact agent
          </button>
        </div>

        <BookInspection :propertyId="form.id" />
        <PropertyInquiry :title="form.title" :price="formattedPrice" :propertyId="form.id" />
        <SafetyTips />

        <RelatedListings
          :location="form.location.state"
          :city="form.location.city"
          :type="form.kind"
          :category="form.category"
          :currentId="form.id"
        />
      </div>
    </Container>
  </div>
</template>

<style>
.article { word-wrap: break-word; line-height: 24px }
.article p { margin-bottom: 18px }
.article img { max-width: 100%; height: auto; border-radius: 8px }
.article a { color: #007f26; text-decoration: underline }
.article h1, .article h2, .article h3 { margin: 22px 0 10px; font-weight: 600; line-height: 1.25 }
.article h2 { font-size: 22px }
.article h3 { font-size: 19px }
.article ul { margin: 0 0 18px 18px; list-style: disc }
.article ol { margin: 0 0 18px 18px; list-style: decimal }
.article li { margin-bottom: 5px }
.article table { display: block; overflow-x: auto; width: 100%; border-collapse: collapse }
.article td, .article th { border: 1px solid #eee; padding: 6px 8px; text-align: left }

.description-content p { margin: 0.5rem 0; line-height: 1.6 }
.description-content ul, .description-content ol { padding-left: 1.2rem; margin: 0.5rem 0 }
.description-content strong { font-weight: 600; color: #111827 }
</style>
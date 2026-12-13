<script lang="ts" setup>
import type { DiscoveryMode } from '~/composables/usePhotoDiscovery'

type HomeViewMode = 'all' | DiscoveryMode
type GalleryLayout = 'big' | 'masonry' | 'grid'
type GalleryColumns = number | 'auto'

const props = withDefaults(
  defineProps<{
    maxWidth?: string
    viewMode?: HomeViewMode
    layoutMode?: GalleryLayout
    columnCount?: GalleryColumns
    maxColumnCount?: number
    showGalleryControls?: boolean
    mapOverlay?: boolean
  }>(),
  {
    viewMode: 'all',
    layoutMode: 'masonry',
    columnCount: 'auto',
    maxColumnCount: 8,
    showGalleryControls: true,
    mapOverlay: false,
  },
)

const resolvedMaxWidth = computed(() => {
  if (props.maxWidth) return props.maxWidth

  const contentWidth = String(
    getSetting('app:appearance.home.contentWidth') || 'wide',
  )
  return (
    {
      contained: '1280px',
      wide: '1600px',
      full: '1920px',
    }[contentWidth] || '1600px'
  )
})

const emit = defineEmits<{
  'update:viewMode': [value: HomeViewMode]
  'update:layoutMode': [value: GalleryLayout]
  'update:columnCount': [value: GalleryColumns]
}>()

const colorMode = useColorMode()
const siteTitle = computed(() => String(getSetting('app:title') || 'LumaAtlas'))
const siteLogo = computed(() => String(getSetting('app:logoUrl') || ''))
const showGlobeNav = computed(
  () => getSetting('app:appearance.home.showGlobeNav') !== false,
)
const showAlbumsNav = computed(
  () => getSetting('app:appearance.home.showAlbumsNav') !== false,
)
const showAboutNav = computed(
  () => getSetting('app:appearance.home.showAboutNav') === true,
)

const navItems = computed(() => {
  const navigation = getSetting('app:appearance.home.navigation')
  const configuredOrder =
    navigation && typeof navigation === 'object' && !Array.isArray(navigation)
      ? (navigation as Record<string, unknown>).order
      : []
  const allowedOrder = ['globe', 'albums', 'about']
  const order = [
    ...new Set([
      ...(Array.isArray(configuredOrder) ? configuredOrder : []),
      ...allowedOrder,
    ]),
  ].filter(
    (item): item is string =>
      typeof item === 'string' && allowedOrder.includes(item),
  )
  const pages = {
    globe: {
      to: '/globe',
      label: $t('title.globe'),
      visible: showGlobeNav.value,
    },
    albums: {
      to: '/albums',
      label: $t('title.albums'),
      visible: showAlbumsNav.value,
    },
    about: {
      to: '/about',
      label: $t('title.about'),
      visible: showAboutNav.value,
    },
  }

  return [
    { to: '/', label: $t('title.home'), visible: true },
    ...order.map((id) => pages[id as keyof typeof pages]),
  ]
})

const viewItems: Array<{
  value: HomeViewMode
  label: string
  description: string
  icon: string
}> = [
  {
    value: 'all',
    label: $t('discovery.modes.all.label'),
    description: $t('discovery.modes.all.description'),
    icon: 'lucide:images',
  },
  {
    value: 'featured',
    label: $t('discovery.modes.featured.label'),
    description: $t('discovery.modes.featured.description'),
    icon: 'lucide:sparkles',
  },
  {
    value: 'recent',
    label: $t('discovery.modes.recent.label'),
    description: $t('discovery.modes.recent.description'),
    icon: 'lucide:clock-3',
  },
  {
    value: 'random',
    label: $t('discovery.modes.random.label'),
    description: $t('discovery.modes.random.description'),
    icon: 'lucide:dices',
  },
  {
    value: 'nearby',
    label: $t('discovery.modes.nearby.label'),
    description: $t('discovery.modes.nearby.description'),
    icon: 'lucide:navigation',
  },
  {
    value: 'faraway',
    label: $t('discovery.modes.faraway.label'),
    description: $t('discovery.modes.faraway.description'),
    icon: 'lucide:plane',
  },
]

const gallerySettingsOpen = ref(false)
const desktopViewOpen = ref(false)
const mobileLayoutOpen = ref(false)
const mobileNav = ref<HTMLElement | null>(null)
const { height: mobileNavHeight } = useElementSize(mobileNav)
const canHover = useMediaQuery(
  '(min-width: 1024px) and (hover: hover) and (pointer: fine)',
)
const tooltips = computed(() => ({
  disabled: !canHover.value,
  ignoreNonKeyboardFocus: true,
}))
// Leave the second row clear when a menu opens from the toolbar above it.
const toolbarMenu = computed(() => ({
  content: {
    sideOffset: mobileNavHeight.value ? mobileNavHeight.value + 16 : 8,
  },
  ui: {
    content:
      'max-lg:max-h-[var(--reka-popover-content-available-height)] max-lg:overflow-y-auto',
  },
}))
const currentViewItem = computed(
  () =>
    viewItems.find((item) => item.value === props.viewMode) || viewItems[0]!,
)

const selectViewMode = (value: HomeViewMode) => {
  emit('update:viewMode', value)
  gallerySettingsOpen.value = false
  desktopViewOpen.value = false
}

const selectLayoutMode = (value: GalleryLayout) => {
  emit('update:layoutMode', value)
  mobileLayoutOpen.value = false
}

const selectColumnCount = (value: GalleryColumns) => {
  emit('update:columnCount', value)
}

const layoutItems: Array<{
  value: GalleryLayout
  label: string
  icon: string
}> = [
  { value: 'big', label: '大图', icon: 'lucide:gallery-vertical-end' },
  { value: 'masonry', label: '瀑布流', icon: 'lucide:panels-top-left' },
  { value: 'grid', label: '方格', icon: 'lucide:grid-2x2' },
]
const currentLayoutItem = computed(
  () =>
    layoutItems.find((item) => item.value === props.layoutMode) ||
    layoutItems[0]!,
)

const columnItems: Array<{ value: GalleryColumns; label: string }> = [
  { value: 'auto', label: '自动' },
  ...Array.from({ length: 8 }, (_, index) => ({
    value: index + 1,
    label: String(index + 1),
  })),
]
const availableColumnItems = computed(() =>
  columnItems.filter(
    (item) => item.value === 'auto' || item.value <= props.maxColumnCount,
  ),
)
const displayedColumnCount = computed(() =>
  props.columnCount === 'auto'
    ? 'auto'
    : Math.min(props.columnCount, props.maxColumnCount),
)
const columnFeedback = computed(() => {
  if (props.columnCount === 'auto') {
    return `自动布局，当前屏宽最多 ${props.maxColumnCount} 列`
  }
  if (props.columnCount > props.maxColumnCount) {
    return `原选 ${props.columnCount} 列，当前屏宽显示 ${props.maxColumnCount} 列`
  }
  return `当前显示 ${props.columnCount} 列`
})

const isDark = computed({
  get: () => colorMode.value === 'dark',
  set: (value) => {
    colorMode.preference = value ? 'dark' : 'light'
  },
})
const toggleColorMode = () => {
  isDark.value = !isDark.value
}

const { hasActiveFilters, selectedCounts } = usePhotoFilters()
const totalSelectedFilters = computed(() =>
  Object.values(selectedCounts.value).reduce(
    (total, count) => total + count,
    0,
  ),
)
const {
  currentSortLabel,
  currentSortIcon,
  currentSortOption,
  availableSorts,
  setSortOption,
} = usePhotoSort()
</script>

<template>
  <header
    class="gallery-header top-0 z-40 w-full shrink-0 backdrop-blur-xl"
    :class="
      mapOverlay
        ? 'absolute bg-white/65 dark:bg-neutral-950/65'
        : 'sticky bg-white/90 dark:bg-neutral-950/90'
    "
  >
    <div
      class="mx-auto px-3 min-[360px]:px-4 sm:px-5 lg:px-7 lg:py-3"
      :style="{ maxWidth: resolvedMaxWidth }"
    >
      <div
        class="flex min-h-10 items-center justify-between gap-1 max-lg:border-b max-lg:border-neutral-200/70 max-lg:py-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-5 dark:max-lg:border-neutral-800/70"
      >
        <NuxtLink
          to="/"
          class="inline-flex min-w-0 w-fit max-w-full items-center gap-1.5 text-neutral-950 min-[360px]:gap-2 sm:gap-2.5 dark:text-white"
        >
          <img
            v-if="siteLogo"
            :src="siteLogo"
            :alt="siteTitle"
            class="size-7 shrink-0 rounded-full object-contain min-[360px]:size-8"
          />
          <span
            v-else
            class="grid size-7 shrink-0 place-items-center text-neutral-800 min-[360px]:size-8 max-lg:rounded-full max-lg:bg-neutral-100 lg:size-7 dark:text-neutral-100 dark:max-lg:bg-neutral-900"
          >
            <Icon
              name="lucide:aperture"
              class="size-5 lg:size-7"
            />
          </span>
          <span class="font-brand truncate text-lg font-normal sm:text-2xl">{{
            siteTitle
          }}</span>
        </NuxtLink>

        <nav
          class="gallery-nav hidden items-center gap-9 font-display text-base text-neutral-500 lg:flex dark:text-neutral-400"
          aria-label="Primary navigation"
        >
          <NuxtLink
            v-for="item in navItems.filter((item) => item.visible)"
            :key="item.to"
            :to="item.to"
            class="transition-colors hover:text-neutral-950 dark:hover:text-white"
            active-class="text-neutral-950 dark:text-white"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div
          class="gallery-tools flex shrink-0 items-center justify-self-end font-sans min-[360px]:gap-0.5"
        >
          <div
            v-if="showGalleryControls"
            class="gallery-layout mr-2 hidden items-center gap-0.5 rounded-lg bg-neutral-100/90 p-1 sm:flex dark:bg-white/8"
          >
            <UTooltip
              v-for="item in layoutItems"
              :key="item.value"
              :text="item.label"
              v-bind="tooltips"
            >
              <UButton
                :icon="item.icon"
                size="sm"
                color="neutral"
                :variant="layoutMode === item.value ? 'soft' : 'ghost'"
                :aria-label="item.label"
                :aria-pressed="layoutMode === item.value"
                @click="emit('update:layoutMode', item.value)"
              />
            </UTooltip>

            <UPopover
              v-if="layoutMode !== 'big'"
              v-bind="toolbarMenu"
            >
              <UTooltip
                text="显示列数"
                v-bind="tooltips"
              >
                <UButton
                  icon="lucide:columns-3"
                  size="sm"
                  color="neutral"
                  :variant="columnCount === 'auto' ? 'ghost' : 'soft'"
                  aria-label="显示列数"
                />
              </UTooltip>
              <template #content>
                <div class="w-64 p-3 font-sans">
                  <div class="flex items-center justify-between gap-3">
                    <span class="text-sm font-medium">显示列数</span>
                    <span class="text-xs text-neutral-500">仅当前浏览器</span>
                  </div>
                  <div class="mt-3 grid grid-cols-4 gap-1">
                    <UButton
                      v-for="item in availableColumnItems"
                      :key="item.value"
                      :label="item.label"
                      size="sm"
                      color="neutral"
                      :variant="
                        displayedColumnCount === item.value ? 'soft' : 'ghost'
                      "
                      class="justify-center"
                      @click="emit('update:columnCount', item.value)"
                    />
                  </div>
                  <p
                    class="mt-2 text-xs text-neutral-500"
                    aria-live="polite"
                  >
                    {{ columnFeedback }}
                  </p>
                </div>
              </template>
            </UPopover>
          </div>

          <UPopover
            v-if="showGalleryControls"
            v-model:open="mobileLayoutOpen"
            v-bind="toolbarMenu"
            class="sm:hidden"
          >
            <UButton
              :icon="currentLayoutItem.icon"
              size="sm"
              color="neutral"
              variant="ghost"
              :aria-label="`布局：${currentLayoutItem.label}`"
            />
            <template #content>
              <div
                class="w-[min(20rem,calc(100vw-2rem))] bg-default p-3 font-sans"
              >
                <p class="mb-2 px-1 text-xs text-muted">展示方式</p>
                <div
                  class="grid grid-cols-3 gap-1 rounded-md bg-neutral-100 p-1 dark:bg-neutral-900"
                  role="group"
                  aria-label="展示方式"
                >
                  <button
                    v-for="item in layoutItems"
                    :key="item.value"
                    type="button"
                    class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-sm px-1 py-1.5 text-center text-[11px] leading-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    :class="
                      layoutMode === item.value
                        ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white'
                    "
                    :aria-pressed="layoutMode === item.value"
                    @click="selectLayoutMode(item.value)"
                  >
                    <Icon
                      :name="item.icon"
                      class="size-4 shrink-0"
                    />
                    <span class="whitespace-nowrap">{{ item.label }}</span>
                  </button>
                </div>
                <template v-if="layoutMode !== 'big'">
                  <p class="mb-2 mt-4 text-xs text-neutral-500">显示列数</p>
                  <div class="grid grid-cols-3 gap-1">
                    <UButton
                      v-for="item in availableColumnItems"
                      :key="item.value"
                      :label="item.label"
                      size="xs"
                      color="neutral"
                      :variant="
                        displayedColumnCount === item.value ? 'soft' : 'ghost'
                      "
                      class="justify-center text-xs"
                      @click="selectColumnCount(item.value)"
                    />
                  </div>
                  <p
                    class="mt-2 text-xs text-muted"
                    aria-live="polite"
                  >
                    {{ columnFeedback }}
                  </p>
                </template>
              </div>
            </template>
          </UPopover>

          <div
            v-if="showGalleryControls"
            class="hidden sm:block"
          >
            <UPopover
              v-model:open="desktopViewOpen"
              v-bind="toolbarMenu"
            >
              <UTooltip
                text="浏览"
                v-bind="tooltips"
              >
                <UButton
                  :icon="currentViewItem.icon"
                  size="sm"
                  color="neutral"
                  :variant="viewMode === 'all' ? 'ghost' : 'soft'"
                  :aria-label="`浏览：${currentViewItem.label}`"
                >
                  <span class="hidden lg:inline">{{
                    currentViewItem.label
                  }}</span>
                </UButton>
              </UTooltip>
              <template #content>
                <div
                  class="w-44 p-1.5 font-sans"
                  role="group"
                  aria-label="浏览照片"
                >
                  <button
                    v-for="item in viewItems"
                    :key="item.value"
                    type="button"
                    :aria-pressed="viewMode === item.value"
                    class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    :class="
                      viewMode === item.value
                        ? 'bg-neutral-100 text-neutral-950 dark:bg-neutral-800 dark:text-white'
                        : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-900'
                    "
                    @click="selectViewMode(item.value)"
                  >
                    <Icon
                      :name="item.icon"
                      class="size-4 shrink-0"
                    />
                    <span class="min-w-0 flex-1">{{ item.label }}</span>
                    <Icon
                      v-if="viewMode === item.value"
                      name="lucide:check"
                      class="size-4 shrink-0"
                    />
                  </button>
                </div>
              </template>
            </UPopover>
          </div>

          <div
            v-if="showGalleryControls"
            class="sm:hidden"
          >
            <UDrawer
              v-model:open="gallerySettingsOpen"
              title="浏览"
              :ui="{
                content: 'max-h-[88svh]',
                body: 'p-0 sm:p-0',
              }"
            >
              <UButton
                :icon="currentViewItem.icon"
                size="sm"
                color="neutral"
                :variant="viewMode === 'all' ? 'ghost' : 'soft'"
                aria-label="浏览"
              />

              <template #body>
                <div
                  class="mx-auto w-full max-w-3xl overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6"
                >
                  <section>
                    <div class="divide-y divide-default">
                      <button
                        v-for="item in viewItems"
                        :key="item.value"
                        type="button"
                        class="flex w-full min-h-14 items-center gap-3 py-2 text-left transition-colors"
                        :aria-pressed="viewMode === item.value"
                        :class="
                          viewMode === item.value
                            ? 'text-highlighted'
                            : 'text-muted hover:text-highlighted'
                        "
                        @click="selectViewMode(item.value)"
                      >
                        <Icon
                          :name="item.icon"
                          class="mt-0.5 size-5 shrink-0"
                        />
                        <span class="min-w-0">
                          <span class="block text-sm font-medium">{{
                            item.label
                          }}</span>
                          <span class="block text-xs text-muted">{{
                            item.description
                          }}</span>
                        </span>
                        <Icon
                          v-if="viewMode === item.value"
                          class="ml-auto size-5 shrink-0"
                          name="lucide:check"
                        />
                      </button>
                    </div>
                  </section>
                </div>
              </template>
            </UDrawer>
          </div>

          <UPopover
            v-if="showGalleryControls"
            v-bind="toolbarMenu"
          >
            <UTooltip
              :text="$t('ui.action.filter.tooltip')"
              v-bind="tooltips"
            >
              <UChip
                inset
                size="sm"
                color="info"
                :show="totalSelectedFilters > 0"
              >
                <UButton
                  icon="lucide:funnel"
                  size="sm"
                  :color="hasActiveFilters ? 'info' : 'neutral'"
                  variant="ghost"
                  :aria-label="$t('ui.action.filter.tooltip')"
                />
              </UChip>
            </UTooltip>
            <template #content>
              <div class="p-3 sm:p-4">
                <OverlayFilterPanel />
              </div>
            </template>
          </UPopover>

          <UPopover
            v-if="showGalleryControls"
            v-bind="toolbarMenu"
          >
            <UTooltip
              :text="$t('ui.action.sort.tooltip')"
              v-bind="tooltips"
            >
              <UButton
                :icon="currentSortIcon"
                size="sm"
                :color="
                  currentSortOption?.key === 'dateTaken-desc'
                    ? 'neutral'
                    : 'info'
                "
                variant="ghost"
                :aria-label="$t('ui.action.sort.tooltip')"
              />
            </UTooltip>
            <template #content>
              <div class="w-60 space-y-1 p-2">
                <UButton
                  v-for="sort in availableSorts"
                  :key="sort.key"
                  :icon="sort.icon"
                  :variant="
                    currentSortLabel === sort.labelI18n ? 'soft' : 'ghost'
                  "
                  color="neutral"
                  size="sm"
                  block
                  class="justify-start"
                  @click="setSortOption(sort.key)"
                >
                  {{ $t(sort.labelI18n) }}
                </UButton>
              </div>
            </template>
          </UPopover>

          <UTooltip
            :text="$t('ui.action.theme.tooltip')"
            v-bind="tooltips"
          >
            <UButton
              :icon="isDark ? 'lucide:sun' : 'lucide:moon'"
              size="sm"
              color="neutral"
              variant="ghost"
              :aria-label="$t('ui.action.theme.tooltip')"
              @click="toggleColorMode"
            />
          </UTooltip>
        </div>
      </div>

      <nav
        ref="mobileNav"
        class="scrollbar-hidden -mx-2 flex items-center gap-2 overflow-x-auto font-sans text-sm text-neutral-500 lg:hidden dark:text-neutral-400"
        aria-label="Primary navigation"
      >
        <NuxtLink
          v-for="item in navItems.filter((item) => item.visible)"
          :key="item.to"
          :to="item.to"
          class="flex min-h-11 shrink-0 items-center px-2 transition-colors hover:text-neutral-950 dark:hover:text-white"
          active-class="text-neutral-950 dark:text-white"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.gallery-header {
  box-shadow: 0 1px 0 color-mix(in srgb, currentColor 7%, transparent);
}
.gallery-nav a {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 2.6rem;
}
.gallery-nav a[aria-current='page']::after {
  position: absolute;
  bottom: 0.15rem;
  width: 1.2rem;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
  content: '';
}
.gallery-layout :deep(button[aria-pressed='true']) {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg);
  box-shadow: 0 1px 3px rgb(0 0 0 / 12%);
}
@media (min-width: 1024px) {
  .gallery-tools :deep(button) {
    min-height: 2rem;
    min-width: 2rem;
    justify-content: center;
  }
  .gallery-tools :deep(.iconify) {
    width: 1.1rem;
    height: 1.1rem;
  }
}
@media (max-width: 1023px) {
  .gallery-tools :deep(button) {
    justify-content: center;
    min-width: 2.125rem;
    min-height: 2.5rem;
  }
  .gallery-layout :deep(button) {
    min-height: 2rem;
  }
}
</style>

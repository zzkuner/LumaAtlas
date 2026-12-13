<script lang="ts" setup>
import '@/assets/css/heatmap.css'
import type { CalendarItem } from '~/components/ui/CalendarHeatmap/Heatmap'

definePageMeta({
  layout: 'dashboard',
})

useHead({
  title: $t('title.dashboard'),
})

const dayjs = useDayjs()
const { photos, refresh: refreshPhotos } = usePhotos()
const recentPhotos = computed(() =>
  [...photos.value]
    .sort(
      (a, b) =>
        dayjs(b.lastModified).valueOf() - dayjs(a.lastModified).valueOf(),
    )
    .slice(0, 6),
)

const { data: dashboardStats, refresh: refreshStats } =
  await useFetch('/api/system/stats')
const { data: queueSummary, refresh: refreshQueueSummary } = await useFetch(
  '/api/queue/task/list',
  { query: { limit: 1 } },
)

const isLoading = ref(false)

// 年份选择器相关状态
const selectedYear = ref<number | 'recent'>('recent')

const refreshData = async (includePhotos = false) => {
  if (isLoading.value) return
  isLoading.value = true
  try {
    await Promise.all([
      refreshStats(),
      refreshQueueSummary(),
      includePhotos ? refreshPhotos() : undefined,
    ])
  } finally {
    isLoading.value = false
  }
}

const queueStatus = computed(() => {
  const stats = queueSummary.value?.stats
  if (!stats) return '未知'
  if (stats.failed > 0) return `${stats.failed} 个失败`
  if (stats.processing > 0) return `${stats.processing} 个处理中`
  if (stats.pending > 0) return `${stats.pending} 个等待中`
  return '空闲'
})
const queueStatusColor = computed(() => {
  const stats = queueSummary.value?.stats
  if (stats?.failed) return 'red'
  if (stats?.processing) return 'blue'
  if (stats?.pending) return 'orange'
  return 'gray'
})

let refreshInterval: ReturnType<typeof setInterval> | undefined
const refreshWhenVisible = () => {
  if (document.visibilityState === 'visible') void refreshData()
}
onMounted(() => {
  refreshInterval = setInterval(refreshWhenVisible, 30000)
  document.addEventListener('visibilitychange', refreshWhenVisible)
})

onBeforeUnmount(() => {
  if (refreshInterval) clearInterval(refreshInterval)
  document.removeEventListener('visibilitychange', refreshWhenVisible)
})

const memoryPercent = computed(() => {
  const memory = dashboardStats.value?.memory
  return memory?.total ? Math.round((memory.used / memory.total) * 100) : 0
})

const workerSummary = computed(() => {
  const stats = dashboardStats.value?.workerPool
  const finished = (stats?.totalProcessed || 0) + (stats?.totalErrors || 0)
  return [
    {
      label: '活跃进程',
      value: `${stats?.activeWorkers || 0} / ${stats?.totalWorkers || 0}`,
    },
    {
      label: '成功率',
      value: finished
        ? `${Math.round(stats?.averageSuccessRate || 0)}%`
        : '暂无',
    },
    { label: '已处理', value: stats?.totalProcessed || 0 },
    {
      label: '失败',
      value: stats?.totalErrors || 0,
      warning: Boolean(stats?.totalErrors),
    },
  ]
})

const heatmapContainer = ref<HTMLElement>()
const scrollCalendar = () => {
  const el = heatmapContainer.value
  if (el) el.scrollLeft = selectedYear.value === 'recent' ? el.scrollWidth : 0
}
useResizeObserver(heatmapContainer, scrollCalendar)
watch(selectedYear, scrollCalendar, { flush: 'post' })

// 获取所有有照片的年份
const availableYears = computed(() => {
  if (!photos.value || photos.value.length === 0) return []

  const years = new Set<number>()
  photos.value.forEach((photo) => {
    if (photo.dateTaken) {
      const year = dayjs(photo.dateTaken).year()
      years.add(year)
    }
  })

  return Array.from(years).sort((a, b) => b - a) // 降序排列，最新年份在前
})

const heatmapData = computed(() => {
  if (!photos.value || photos.value.length === 0) return []

  const dateCountMap = new Map<string, number>()

  // 计算起止范围
  let start, end
  if (selectedYear.value === 'recent') {
    start = dayjs().subtract(1, 'year')
    end = dayjs().add(1, 'day') // 包含今天
  } else {
    start = dayjs(`${selectedYear.value}-01-01`).startOf('year')
    end = dayjs(`${selectedYear.value}-01-01`).endOf('year')
  }

  photos.value.forEach((photo) => {
    if (!photo.dateTaken) return
    const photoDate = dayjs(photo.dateTaken)

    if (photoDate.isBetween(start, end, 'day', '[]')) {
      const date = photoDate.format('YYYY-MM-DD')
      dateCountMap.set(date, (dateCountMap.get(date) || 0) + 1)
    }
  })

  return Array.from(dateCountMap.entries()).map(([date, count]) => ({
    date,
    count,
  }))
})

const heatmapStartDate = computed(() => {
  if (selectedYear.value === 'recent') {
    return dayjs().subtract(1, 'year').toDate()
  }
  return dayjs(`${selectedYear.value}-01-01`).startOf('year').toDate()
})

const heatmapEndDate = computed(() => {
  if (selectedYear.value === 'recent') {
    return dayjs().add(1, 'day').toDate()
  }
  return dayjs(`${selectedYear.value}-01-01`).endOf('year').toDate()
})

const yearOptions = computed(() => {
  const options: Array<{ label: string; value: number | 'recent' }> = [
    {
      label: $t('common.heatmap.legend.recentlyYear'),
      value: 'recent' as const,
    },
  ]

  availableYears.value.forEach((year) => {
    options.push({ label: year.toString(), value: year })
  })

  return options
})
</script>

<template>
  <UDashboardPanel class="min-w-0 overflow-hidden">
    <template #header>
      <UDashboardNavbar :title="$t('dashboard.overview.title')">
        <template #right>
          <div class="flex items-center gap-2">
            <UTooltip :text="$t('dashboard.photos.toolbar.refresh')">
              <UButton
                icon="lucide:refresh-cw"
                color="neutral"
                variant="ghost"
                :loading="isLoading"
                :aria-label="$t('dashboard.photos.toolbar.refresh')"
                @click="refreshData(true)"
              />
            </UTooltip>
            <UTooltip :text="$t('ui.action.home.tooltip')">
              <UButton
                icon="lucide:external-link"
                color="neutral"
                variant="outline"
                to="/"
                :aria-label="$t('ui.action.home.tooltip')"
              />
            </UTooltip>
            <UButton
              icon="lucide:image-plus"
              color="primary"
              variant="solid"
              to="/dashboard/photos?upload=1"
              aria-label="上传照片"
            >
              <span>上传</span>
            </UButton>
          </div>
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-7xl flex-col gap-5 sm:gap-7">
        <div
          class="overview-metrics grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4"
        >
          <DashboardIndicator
            :title="$t('dashboard.overview.indicator.totalPhotos')"
            icon="lucide:images"
            color="blue"
            :value="dashboardStats?.photos?.total || 0"
            clickable
            @click="$router.push('/dashboard/photos')"
          />
          <DashboardIndicator
            :title="$t('dashboard.overview.indicator.thisMonth')"
            icon="lucide:calendar-plus"
            color="green"
            :value="dashboardStats?.photos?.thisMonth || 0"
          />
          <DashboardIndicator
            :title="$t('dashboard.overview.indicator.queueStatus.title')"
            icon="lucide:list-checks"
            :color="queueStatusColor"
            :value="queueStatus"
            clickable
            @click="
              $router.push(
                queueSummary?.stats?.failed
                  ? '/dashboard/queue?status=failed'
                  : '/dashboard/queue',
              )
            "
          />
          <DashboardIndicator
            :title="$t('dashboard.overview.indicator.storageUsage')"
            icon="lucide:hard-drive"
            color="blue"
            clickable
            @click="$router.push('/dashboard/settings/storage')"
            :value="formatBytes(dashboardStats?.storage?.totalSize || 0)"
          />
        </div>

        <section
          v-if="recentPhotos.length"
          class="space-y-3"
        >
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-highlighted">最近更新</h2>
            <UButton
              to="/dashboard/photos"
              color="neutral"
              variant="link"
              size="sm"
              trailing-icon="lucide:arrow-right"
              >全部照片</UButton
            >
          </div>
          <div
            class="recent-strip grid grid-cols-3 gap-2 sm:gap-3"
            :style="{ '--recent-count': Math.max(3, recentPhotos.length) }"
          >
            <NuxtLink
              v-for="photo in recentPhotos"
              :key="photo.id"
              :to="{ path: '/dashboard/photos', query: { edit: photo.id } }"
              class="group relative aspect-[4/3] min-w-0 overflow-hidden rounded-md bg-muted sm:max-h-48 focus-visible:outline-primary"
              :aria-label="'编辑 ' + (photo.title || photo.id)"
            >
              <ThumbImage
                class="size-full transition-transform duration-300 motion-safe:group-hover:scale-105"
                :src="photo.thumbnailUrl || photo.originalUrl || ''"
                :sources="photo.thumbnailVariants"
                :thumbhash="photo.thumbnailHash"
                sizes="(max-width: 640px) 33vw, 320px"
                :lazy="false"
                alt=""
              />
              <span
                class="absolute inset-x-0 bottom-0 hidden items-center justify-between gap-2 bg-linear-to-t from-black/75 to-transparent px-3 pt-8 pb-2 text-xs text-white sm:flex"
              >
                <span class="truncate">{{
                  photo.title ||
                  (photo.dateTaken &&
                    dayjs(photo.dateTaken).format('YYYY.MM.DD')) ||
                  photo.id
                }}</span>
                <UIcon
                  name="lucide:pencil"
                  class="size-3.5 shrink-0 opacity-75"
                />
              </span>
            </NuxtLink>
          </div>
        </section>
        <div
          v-else
          class="flex flex-wrap items-center gap-3 border-y border-default py-4"
        >
          <UButton
            to="/dashboard/photos?upload=1"
            icon="lucide:upload"
            >上传照片</UButton
          >
          <UButton
            to="/dashboard/import"
            variant="ghost"
            color="neutral"
            icon="lucide:cloud-download"
            >从存储导入</UButton
          >
        </div>

        <div
          class="grid min-w-0 gap-6 border-t border-default pt-5 xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-8"
        >
          <section class="min-w-0">
            <div class="mb-5 flex items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">拍摄日历</h2>
              <USelectMenu
                v-model="selectedYear"
                :items="yearOptions"
                :disabled="yearOptions.length <= 1"
                :search-input="false"
                value-key="value"
                size="sm"
                variant="outline"
                class="w-28"
                aria-label="拍摄年份"
              />
            </div>
            <div
              class="heatmap-container"
              ref="heatmapContainer"
            >
              <ClientOnly>
                <CalendarHeatmap
                  theme="green"
                  :values="heatmapData"
                  :start-date="heatmapStartDate"
                  :end-date="heatmapEndDate"
                  :round="3"
                  :tooltip-formatter="
                    (item: CalendarItem) => {
                      return $t('common.heatmap.tooltip.data', [
                        $dayjs(item.date).format('LL'),
                        item.count || 0,
                      ])
                    }
                  "
                  :tooltip-no-data-formatter="
                    (date: Date) =>
                      $t('common.heatmap.tooltip.noData', [
                        $dayjs(date).format('LL'),
                      ])
                  "
                  :locale="{
                    months: [
                      $t('common.months.jan'),
                      $t('common.months.feb'),
                      $t('common.months.mar'),
                      $t('common.months.apr'),
                      $t('common.months.may'),
                      $t('common.months.jun'),
                      $t('common.months.jul'),
                      $t('common.months.aug'),
                      $t('common.months.sep'),
                      $t('common.months.oct'),
                      $t('common.months.nov'),
                      $t('common.months.dec'),
                    ],
                    days: [
                      $t('common.days.sun'),
                      $t('common.days.mon'),
                      $t('common.days.tue'),
                      $t('common.days.wed'),
                      $t('common.days.thu'),
                      $t('common.days.fri'),
                      $t('common.days.sat'),
                    ],
                    less: $t('common.heatmap.legend.less'),
                    more: $t('common.heatmap.legend.more'),
                  }"
                  :dark-mode="$colorMode.value === 'dark'"
                >
                </CalendarHeatmap>
                <template #placeholder>
                  <div class="flex items-center justify-center h-[164.5px]">
                    <Icon
                      name="svg-spinners:180-ring-with-bg"
                      class="size-8 opacity-50"
                      mode="svg"
                    />
                  </div>
                </template>
              </ClientOnly>
            </div>
          </section>
          <section class="min-w-0 xl:border-l xl:border-default xl:pl-6">
            <div class="mb-4 flex items-center justify-between">
              <h2 class="font-semibold text-highlighted">任务处理</h2>
              <UButton
                to="/dashboard/queue"
                color="neutral"
                variant="link"
                size="sm"
                trailing-icon="lucide:arrow-right"
                >查看队列</UButton
              >
            </div>
            <dl
              class="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-4 xl:grid-cols-2"
            >
              <div
                v-for="item in workerSummary"
                :key="item.label"
              >
                <dt class="text-xs text-muted">{{ item.label }}</dt>
                <dd
                  class="mt-1 font-medium text-highlighted tabular-nums"
                  :class="{ 'text-error': item.warning }"
                >
                  {{ item.value }}
                </dd>
              </div>
            </dl>
          </section>
        </div>
        <section class="border-t border-default pt-5">
          <h2 class="mb-4 font-semibold text-highlighted">
            {{ $t('dashboard.overview.section.runtimeInfo.title') }}
          </h2>
          <dl
            class="grid grid-cols-2 gap-4 text-sm lg:grid-cols-[1fr_1fr_1.4fr_2fr]"
          >
            <div>
              <dt class="text-xs text-muted">
                {{ $t('dashboard.overview.section.runtimeInfo.version') }}
              </dt>
              <dd class="mt-1.5">v{{ $config.public.VERSION }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                {{ $t('dashboard.overview.section.runtimeInfo.uptime') }}
              </dt>
              <dd class="mt-1.5">
                {{
                  dashboardStats?.uptime
                    ? $dayjs
                        .duration(dashboardStats.uptime, 'seconds')
                        .humanize()
                    : '-'
                }}
              </dd>
            </div>
            <div class="min-w-0">
              <dt class="text-xs text-muted">
                {{ $t('dashboard.overview.section.runtimeInfo.environment') }}
              </dt>
              <dd class="mt-1.5 break-words">
                {{
                  $t(
                    `dashboard.overview.section.runtimeInfo.systems.${dashboardStats?.runningOn || 'unknown'}`,
                  )
                }}
              </dd>
            </div>
            <div
              v-if="dashboardStats?.memory"
              class="min-w-0"
            >
              <dt class="flex justify-between gap-1 text-xs text-muted">
                {{ $t('dashboard.overview.section.memory.title')
                }}<span class="tabular-nums">{{ memoryPercent }}%</span>
              </dt>
              <dd class="mt-2 space-y-1.5 text-xs tabular-nums">
                <UProgress
                  :model-value="memoryPercent"
                  :color="
                    memoryPercent > 90
                      ? 'error'
                      : memoryPercent > 70
                        ? 'warning'
                        : 'primary'
                  "
                  size="xs"
                  aria-label="内存使用率"
                />
                <span class="block"
                  >{{ formatBytes(dashboardStats.memory.used) }} /
                  {{ formatBytes(dashboardStats.memory.total) }}</span
                >
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </template>
  </UDashboardPanel>
</template>

<style>
@media (min-width: 640px) {
  .recent-strip {
    grid-template-columns: repeat(var(--recent-count), minmax(0, 1fr));
  }
  .recent-strip > a {
    width: 100%;
  }
}
@media (min-width: 1024px) {
  .overview-metrics {
    gap: 0;
    border-block: 1px solid var(--ui-border);
    background: var(--ui-bg);
  }
  .overview-metrics > * {
    border: none;
    border-radius: 0;
  }
  .overview-metrics > * + * {
    border-left: 1px solid var(--ui-border);
  }
  .overview-metrics button:hover {
    background-color: color-mix(in srgb, var(--ui-primary) 4%, var(--ui-bg));
  }
}
.heatmap-container {
  overflow-x: auto;
  overflow-y: hidden;
  min-width: 100%;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 0, 0, 0.2) transparent;
}

.heatmap-container::-webkit-scrollbar {
  height: 4px;
}

.heatmap-container::-webkit-scrollbar-track {
  background: rgba(0, 0, 0, 0.05);
  border-radius: 2px;
}

.heatmap-container::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.2);
  border-radius: 2px;
}

.heatmap-container::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.3);
}

/* 暗色模式下的滚动条样式 */
.dark .heatmap-container::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
}

.dark .heatmap-container::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
}

.dark .heatmap-container::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}

.heatmap-container .vch__container {
  min-width: 620px;
}

.vch__day__label,
.vch__month__label,
.vch__legend {
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-neutral-500);
}

.vch__day__label,
.vch__month__label {
  font-size: var(--text-xs);
}
</style>

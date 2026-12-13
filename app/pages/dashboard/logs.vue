<script setup lang="ts">
definePageMeta({
  layout: 'dashboard',
})

interface LogEntry {
  date: string
  args: string[]
  message: string
  messageLower: string
  type: string
  level: number
  tag: string
  tagLower: string
  raw: string
}

const logs = shallowRef<LogEntry[]>([])
const detail = ref<LogEntry | null>(null)
const searchQuery = ref('')
const clearSearch = () => {
  searchQuery.value = ''
}
const selectedLevels = ref<string[]>([])
const selectedTags = ref<string[]>([])
const autoScroll = ref(true)
const isConnected = ref(false)
const connectionStatus = ref('')
const logContainer = ref<HTMLElement>()
const isInitialLoading = ref(false)
const loadingProgress = ref(0)
const normalizedSearchQuery = computed(() =>
  searchQuery.value.trim().toLowerCase(),
)
const scrollTop = ref(0)
const containerHeight = ref(0)

// 批处理队列
const batchQueue: LogEntry[] = []
let batchTimer: ReturnType<typeof setTimeout> | undefined
let readyTimer: ReturnType<typeof setTimeout> | undefined
const MAX_LOG_LINES = 6000
const ROW_HEIGHT = 28
const VIRTUAL_OVERSCAN = 20
const VIRTUAL_BOTTOM_PADDING = 8

let resizeObserver: ResizeObserver | null = null

const logLevels = ['error', 'warn', 'info', 'success', 'debug']

// 根据级别数字获取类型名称
const getLevelType = (level: number): string => {
  const levelMap: Record<number, string> = {
    0: 'error',
    1: 'warn',
    2: 'info',
    3: 'info',
    4: 'debug',
  }
  return levelMap[level] || 'info'
}

// EventSource 连接
let eventSource: EventSource | null = null

// The stream sends individual events, even for the initial history.
function addLogEntry(entry: LogEntry) {
  batchQueue.push(entry)
  if (batchTimer) return
  batchTimer = setTimeout(() => {
    batchTimer = undefined
    logs.value = logs.value.concat(batchQueue.splice(0)).slice(-MAX_LOG_LINES)
    if (autoScroll.value) void scrollToBottom()
  }, 80)
}

const parseLogLine = (line: string): LogEntry | null => {
  try {
    const logData = JSON.parse(line)
    const args = Array.isArray(logData.args)
      ? logData.args.map((arg: unknown) =>
          typeof arg === 'string' ? arg : JSON.stringify(arg),
        )
      : []
    const message = args.join(' ')
    const tag = String(logData.tag || '')

    return {
      date: logData.date,
      args,
      message,
      messageLower: message.toLowerCase(),
      type: logData.type || 'info',
      level: logData.level || 3,
      tag,
      tagLower: tag.toLowerCase(),
      raw: line,
    }
  } catch {
    // 如果解析失败，创建一个fallback日志条目
    const message = line
    return {
      date: new Date().toISOString(),
      args: [line],
      message,
      messageLower: message.toLowerCase(),
      type: 'info',
      level: 3,
      tag: 'fallback',
      tagLower: 'fallback',
      raw: line,
    }
  }
}

// 过滤后的日志
const filteredLogs = computed(() => {
  let filtered = logs.value

  // 按级别过滤
  if (selectedLevels.value.length > 0) {
    filtered = filtered.filter((log) => {
      const logType = log.type || getLevelType(log.level)
      return selectedLevels.value.includes(logType)
    })
  }

  // 按标签过滤
  if (selectedTags.value.length > 0) {
    const selected = new Set(selectedTags.value)
    filtered = filtered.filter((log) => selected.has(log.tag))
  }

  // 按搜索词过滤
  if (normalizedSearchQuery.value) {
    const query = normalizedSearchQuery.value
    filtered = filtered.filter((log) => {
      return log.messageLower.includes(query) || log.tagLower.includes(query)
    })
  }

  return filtered
})

const availableTags = computed(() => {
  const tags = new Set<string>()
  for (const log of logs.value) {
    if (log.tag) {
      tags.add(log.tag)
    }
  }

  return Array.from(tags)
    .sort((a, b) => a.localeCompare(b))
    .map((tag) => ({
      label: tag,
      value: tag,
    }))
})

const totalVirtualHeight = computed(
  () => filteredLogs.value.length * ROW_HEIGHT + VIRTUAL_BOTTOM_PADDING,
)

const virtualStart = computed(() => {
  const start = Math.floor(scrollTop.value / ROW_HEIGHT) - VIRTUAL_OVERSCAN
  return Math.max(0, start)
})

const virtualEnd = computed(() => {
  const visibleCount =
    Math.ceil(containerHeight.value / ROW_HEIGHT) + VIRTUAL_OVERSCAN * 2
  return Math.min(
    filteredLogs.value.length,
    virtualStart.value + Math.max(visibleCount, 1),
  )
})

const virtualOffset = computed(() => virtualStart.value * ROW_HEIGHT)

const visibleLogs = computed(() => {
  return filteredLogs.value.slice(virtualStart.value, virtualEnd.value)
})

// 映射日志级别到 UBadge 颜色
const getBadgeColor = (
  level: string,
):
  | 'error'
  | 'info'
  | 'success'
  | 'primary'
  | 'secondary'
  | 'warning'
  | 'neutral' => {
  const colorMap: Record<
    string,
    | 'error'
    | 'info'
    | 'success'
    | 'primary'
    | 'secondary'
    | 'warning'
    | 'neutral'
  > = {
    error: 'error',
    warn: 'warning',
    info: 'info',
    success: 'success',
    debug: 'neutral',
  }
  return colorMap[level] || 'info'
}

// 获取日志行样式
const getLogLineStyle = (log: LogEntry) => {
  const baseStyle = 'hover:bg-neutral-200 dark:hover:bg-neutral-800'
  const logType = log.type || getLevelType(log.level)
  const levelStyles = {
    error: 'text-red-500 dark:text-red-400 border-l-2 border-red-500 font-bold',
    warn: 'text-yellow-500 dark:text-yellow-400 border-l-2 border-yellow-500 font-bold',
    info: 'text-neutral-400 dark:text-neutral-300 border-l-2 border-blue-500',
    success: 'text-green-500 dark:text-green-400 border-l-2 border-green-500',
    debug:
      'text-neutral-300 dark:text-neutral-400 border-l-2 border-neutral-500',
  }
  return `${baseStyle} ${levelStyles[logType as keyof typeof levelStyles] || levelStyles.info} border-none`
}

const getConnectionStatusColor = ():
  | 'error'
  | 'info'
  | 'success'
  | 'primary'
  | 'secondary'
  | 'warning'
  | 'neutral' => {
  if (connectionStatus.value.includes('实时')) {
    return 'success'
  }
  if (connectionStatus.value.includes('连接')) {
    return 'info'
  }
  if (connectionStatus.value.includes('错误')) {
    return 'error'
  }
  return 'warning'
}

const matchingParts = (message: string) => {
  const query = normalizedSearchQuery.value
  if (!query) return [message]
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return message.split(new RegExp('(' + literal + ')', 'gi'))
}

// 切换自动滚动
const toggleAutoScroll = () => {
  autoScroll.value = !autoScroll.value
  if (autoScroll.value) {
    scrollToBottom()
  }
}

// 滚动到底部
const scrollToBottom = async () => {
  await nextTick()
  if (logContainer.value) {
    logContainer.value.scrollTop = logContainer.value.scrollHeight
  }
}

// 处理滚动事件
const handleScroll = () => {
  if (!logContainer.value) return

  const {
    scrollTop: currentScrollTop,
    scrollHeight,
    clientHeight,
  } = logContainer.value
  scrollTop.value = currentScrollTop
  containerHeight.value = clientHeight
  const isNearBottom = currentScrollTop + clientHeight >= scrollHeight - 50 // 距离底部50px以内
  const isAtTop = currentScrollTop + clientHeight < scrollHeight - 200 // 距离底部200px以上

  // 如果滚动到接近底部，自动开启自动滚动
  if (isNearBottom && !autoScroll.value) {
    autoScroll.value = true
  }
  // 如果用户手动滚动到较高位置，暂停自动滚动
  else if (isAtTop && autoScroll.value) {
    autoScroll.value = false
  }
}

// 连接日志流
const connectLogStream = () => {
  if (eventSource) {
    eventSource.close()
  }

  // 重置状态
  logs.value = []
  batchQueue.length = 0
  isInitialLoading.value = true
  loadingProgress.value = 5

  connectionStatus.value = '正在连接...'
  const limit = window.matchMedia('(max-width: 1023px)').matches ? 500 : 4000
  eventSource = new EventSource(`/api/system/logs?initial=${limit}`)

  eventSource.onopen = () => {
    isConnected.value = true
    connectionStatus.value = '加载历史日志...'
    clearTimeout(readyTimer)
    readyTimer = setTimeout(() => {
      connectionStatus.value = '实时'
      isInitialLoading.value = false
      loadingProgress.value = 100
    }, 1000)
  }

  eventSource.onmessage = (event) => {
    if (!event.data?.trim()) return
    const entry = parseLogLine(event.data)
    if (entry) addLogEntry(entry)
  }

  eventSource.onerror = (error) => {
    clearTimeout(readyTimer)
    isInitialLoading.value = false
    isConnected.value = false
    connectionStatus.value = '连接错误'
    console.error('EventSource error:', error)
  }
}

watch(
  [selectedLevels, selectedTags, searchQuery],
  () => {
    if (autoScroll.value) {
      scrollToBottom()
    }
  },
  { deep: true },
)

onMounted(() => {
  if (logContainer.value) {
    containerHeight.value = logContainer.value.clientHeight
  }

  if (typeof ResizeObserver !== 'undefined' && logContainer.value) {
    resizeObserver = new ResizeObserver((entries) => {
      const [entry] = entries
      if (!entry) return
      containerHeight.value = entry.contentRect.height
    })
    resizeObserver.observe(logContainer.value)
  }

  connectLogStream()
})

onUnmounted(() => {
  clearTimeout(readyTimer)
  clearTimeout(batchTimer)
  if (eventSource) {
    eventSource.close()
  }
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
})
</script>

<template>
  <UDashboardPanel class="min-w-0 overflow-hidden">
    <template #header>
      <UDashboardNavbar :title="$t('title.logs')" />
    </template>

    <template #body>
      <div
        class="flex min-h-64 flex-col flex-1 overflow-hidden border border-default bg-default rounded-lg relative"
      >
        <div class="p-3 sm:p-4 border-b border-default">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <UIcon
                  name="tabler:file-text"
                  class="w-4 h-4 text-primary"
                />
                <h2 class="text-sm sm:text-base font-semibold text-highlighted">
                  app.log
                </h2>
                <UBadge
                  v-if="connectionStatus"
                  size="sm"
                  variant="soft"
                  :color="getConnectionStatusColor()"
                >
                  {{ connectionStatus }}
                </UBadge>
              </div>
              <div
                class="mt-1 flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400"
              >
                <span
                  >总条数/展示: {{ logs.length }}/{{
                    filteredLogs.length
                  }}</span
                >
                <span v-if="availableTags.length"
                  >Tag: {{ availableTags.length }}</span
                >
              </div>
            </div>
          </div>

          <div class="mt-3 flex flex-wrap items-center gap-2">
            <!-- Search -->
            <UInput
              v-model="searchQuery"
              placeholder="搜索日志内容..."
              size="sm"
              class="w-full sm:w-56 md:w-64"
              icon="tabler:search"
              :ui="{ trailing: 'pe-1' }"
            >
              <template
                v-if="searchQuery?.length"
                #trailing
              >
                <UButton
                  color="neutral"
                  variant="link"
                  size="sm"
                  icon="tabler:x"
                  aria-label="Clear search input"
                  @click="clearSearch"
                />
              </template>
            </UInput>
            <!-- Log level -->
            <USelect
              v-model="selectedLevels"
              :items="
                logLevels.map((level) => ({
                  label: level.toUpperCase(),
                  value: level,
                }))
              "
              multiple
              size="sm"
              placeholder="过滤级别"
              class="min-w-0 flex-1 sm:flex-none sm:w-28"
              aria-label="日志级别"
              :clearable="false"
            />
            <USelect
              v-model="selectedTags"
              :items="availableTags"
              multiple
              size="sm"
              placeholder="筛选标签"
              class="min-w-0 flex-1 sm:flex-none sm:w-52"
              aria-label="日志标签"
              :clearable="false"
            />
            <!-- Auto scroll -->
            <UButton
              icon="tabler:arrow-bar-to-down"
              color="neutral"
              size="sm"
              :variant="autoScroll ? 'outline' : 'soft'"
              class="ms-auto sm:ms-0"
              aria-label="自动滚动"
              title="自动滚动"
              :aria-pressed="autoScroll"
              @click="toggleAutoScroll"
            />
          </div>
        </div>
        <!-- 加载进度指示器 -->
        <div
          v-if="isInitialLoading"
          class="absolute inset-0 bg-white/80 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center z-10"
        >
          <div class="text-center">
            <div class="mb-4">
              <UIcon
                name="tabler:loader-2"
                class="animate-spin w-8 h-8 text-blue-500"
              />
            </div>
            <div class="text-sm text-gray-600 dark:text-gray-400 mb-2">
              正在加载历史日志...
            </div>
            <div class="w-64 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                class="bg-blue-500 h-2 rounded-full transition-all duration-300 ease-out"
                :style="{ width: `${loadingProgress}%` }"
              ></div>
            </div>
            <div class="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {{ Math.round(loadingProgress) }}%
            </div>
          </div>
        </div>

        <div
          ref="logContainer"
          class="flex-1 min-h-0 overflow-y-auto overflow-x-auto scroll-smooth font-mono text-sm relative"
          @scroll="handleScroll"
        >
          <div
            class="relative"
            :style="{ height: `${totalVirtualHeight}px` }"
          >
            <div
              class="absolute left-0 right-0 px-2"
              :style="{ transform: `translateY(${virtualOffset}px)` }"
            >
              <div
                v-for="(log, index) in visibleLogs"
                :key="`${virtualStart + index}-${log.raw}`"
                :class="[
                  'px-2 py-0.5 rounded border-l-4',
                  getLogLineStyle(log),
                ]"
                :style="{ height: `${ROW_HEIGHT}px` }"
              >
                <div
                  class="flex items-center gap-1 sm:gap-3 text-xs sm:text-sm h-full"
                >
                  <!-- 时间戳 -->
                  <span
                    class="hidden sm:block text-dimmed text-xs whitespace-nowrap min-w-0 shrink-0"
                  >
                    {{ $dayjs(log.date).format('HH:mm:ss.SSS') }}
                  </span>

                  <!-- 日志级别 -->
                  <UBadge
                    size="sm"
                    :variant="log.level <= 1 ? 'solid' : 'soft'"
                    :color="getBadgeColor(log.type || getLevelType(log.level))"
                  >
                    {{
                      (log.type || getLevelType(log.level))
                        .toUpperCase()
                        .slice(0, 4)
                    }}
                  </UBadge>

                  <button
                    type="button"
                    class="min-w-0 flex-1 truncate text-left hover:underline"
                    @click="detail = log"
                  >
                    <template
                      v-for="(part, i) in matchingParts(log.message)"
                      :key="i"
                    >
                      <mark v-if="i % 2">{{ part }}</mark>
                      <template v-else>{{ part }}</template>
                    </template>
                  </button>

                  <!-- 标签 -->
                  <span
                    v-if="log.tag"
                    class="hidden sm:block max-w-40 text-xs shrink-0 truncate text-muted"
                  >
                    {{ log.tag }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 空状态 -->
            <div
              v-if="filteredLogs.length === 0"
              class="text-center py-8 text-gray-500 dark:text-gray-400 absolute inset-0"
            >
              <div v-if="logs.length === 0">等待日志数据...</div>
              <div v-else>没有匹配的日志条目</div>
            </div>
          </div>
        </div>
      </div>
      <UModal
        :open="!!detail"
        title="日志详情"
        @update:open="!$event && (detail = null)"
      >
        <template #body>
          <pre class="whitespace-pre-wrap break-all text-sm">{{
            detail?.raw
          }}</pre>
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>

<style scoped>
/* 自定义滚动条样式 */
.overflow-y-auto::-webkit-scrollbar {
  width: 8px;
}

.overflow-y-auto::-webkit-scrollbar-track {
  background: color-mix(in oklab, var(--ui-color-neutral-200) 50%, transparent);
}

.overflow-y-auto::-webkit-scrollbar-thumb {
  background: color-mix(in oklab, var(--ui-color-neutral-400) 50%, transparent);
  border-radius: 4px;
}

.overflow-y-auto::-webkit-scrollbar-thumb:hover {
  background: color-mix(in oklab, var(--ui-color-neutral-600) 50%, transparent);
}

mark {
  border-radius: 2px;
  padding: 0 2px;
}
</style>

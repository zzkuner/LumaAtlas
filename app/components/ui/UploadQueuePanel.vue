<script lang="ts" setup>
interface UploadFile {
  file: File
  fileName: string
  fileId: string
  status:
    | 'waiting'
    | 'preparing'
    | 'uploading'
    | 'processing'
    | 'completed'
    | 'error'
    | 'skipped'
    | 'blocked'
  stage?: string | null
  progress?: number
  error?: string
  taskId?: number
  uploadProgress?: {
    loaded: number
    total: number
    percentage: number
    speed?: number
    timeRemaining?: number
    speedText?: string
    timeRemainingText?: string
  }
  canAbort?: boolean
  abortUpload?: () => void
}

const props = defineProps<{
  uploadingFiles: Map<string, UploadFile>
  collapsed?: boolean
}>()

const emit = defineEmits<{
  removeFile: [fileId: string]
  clearCompleted: []
  clearAll: []
  toggle: []
  goToQueue: []
}>()

const isCollapsed = ref(props.collapsed || false)

// 计算统计信息
const stats = computed(() => {
  const files = Array.from(props.uploadingFiles.values())
  return {
    total: files.length,
    waiting: files.filter((f) => f.status === 'waiting').length,
    uploading: files.filter((f) => f.status === 'uploading').length,
    processing: files.filter((f) => f.status === 'processing').length,
    completed: files.filter((f) => f.status === 'completed').length,
    error: files.filter((f) => f.status === 'error').length,
    skipped: files.filter((f) => f.status === 'skipped').length,
    blocked: files.filter((f) => f.status === 'blocked').length,
    active: files.filter(
      (f) => f.status === 'uploading' || f.status === 'processing',
    ).length,
    pending: files.filter(
      (f) => f.status === 'waiting' || f.status === 'preparing',
    ).length,
  }
})

// 计算整体进度
const overallProgress = computed(() => {
  const files = Array.from(props.uploadingFiles.values())
  if (files.length === 0) return 0

  let totalProgress = 0
  files.forEach((file) => {
    if (file.status === 'completed') {
      // 完成状态：100%
      totalProgress += 100
    } else if (file.status === 'uploading' && file.progress !== undefined) {
      // 上传中：上传进度 * 0.7（上传占总进度的70%）
      totalProgress += file.progress * 0.7
    } else if (file.status === 'processing') {
      // 处理中：上传完成(70%)
      totalProgress += 70
    } else if (file.status === 'preparing') {
      // 准备中：0%
      totalProgress += 0
    } else if (file.status === 'waiting') {
      // 等待状态：0%
      totalProgress += 0
    } else if (file.status === 'skipped' || file.status === 'blocked') {
      // 跳过或被阻止：0%（不参与进度计算）
      totalProgress += 0
    }
  })

  return Math.round(totalProgress / files.length)
})

// 计算状态颜色
const statusColor = computed(() => {
  if (stats.value.error > 0 || stats.value.blocked > 0) return 'error'
  if (stats.value.active > 0) return 'primary'
  if (stats.value.skipped > 0 && stats.value.active === 0) return 'warning'
  if (stats.value.completed > 0 && stats.value.active === 0) return 'success'
  return 'neutral'
})

// 切换折叠状态
const toggleCollapsed = () => {
  isCollapsed.value = !isCollapsed.value
  emit('toggle')
}

const hasActive = computed(() => stats.value.active + stats.value.pending > 0)
const failures = computed(() => stats.value.error + stats.value.blocked)
watch(hasActive, (active) => {
  if (active || failures.value) isCollapsed.value = false
  else if (stats.value.completed === stats.value.total) isCollapsed.value = true
})
</script>

<template>
  <section
    v-if="stats.total"
    class="min-w-0 rounded-lg border border-default bg-default"
    aria-label="本次上传"
  >
    <div class="flex items-center gap-2 px-3 py-2">
      <button
        type="button"
        :aria-expanded="!isCollapsed"
        class="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-medium"
        @click="toggleCollapsed"
      >
        <UIcon
          :name="isCollapsed ? 'lucide:chevron-right' : 'lucide:chevron-down'"
          class="size-4"
        />
        <span>上传 {{ stats.completed }} / {{ stats.total }}</span>
        <span
          v-if="hasActive"
          class="text-xs text-primary"
          >{{ Math.round(overallProgress) }}%</span
        >
        <span
          v-if="failures"
          class="text-xs text-error"
          >{{ failures }} 异常</span
        >
        <span
          v-if="stats.skipped"
          class="text-xs text-muted"
          >{{ stats.skipped }} 跳过</span
        >
      </button>
      <UButton
        variant="ghost"
        color="neutral"
        icon="lucide:list-checks"
        title="处理任务"
        aria-label="处理任务"
        @click="emit('goToQueue')"
      />
      <UButton
        v-if="!hasActive"
        variant="ghost"
        color="neutral"
        icon="lucide:x"
        title="关闭上传记录"
        aria-label="关闭上传记录"
        @click="emit('clearAll')"
      />
      <UButton
        v-else-if="stats.completed"
        variant="ghost"
        color="neutral"
        size="xs"
        @click="emit('clearCompleted')"
        >清除已完成</UButton
      >
    </div>
    <UProgress
      v-if="hasActive"
      size="xs"
      :model-value="overallProgress"
      :color="statusColor"
    />
    <div
      v-if="!isCollapsed"
      class="max-h-[min(28dvh,18rem)] space-y-1 overflow-y-auto border-t border-default p-2"
    >
      <UploadQueueItem
        v-for="[fileId, uploadingFile] in uploadingFiles"
        :key="fileId"
        :uploading-file="uploadingFile"
        :file-id="fileId"
        @remove-file="emit('removeFile', $event)"
      />
    </div>
  </section>
</template>

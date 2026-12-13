<script setup lang="ts">
import { r2DeliverySchema, type R2StorageConfig } from '~~/shared/types/storage'
import { r2AssetUrl, r2DeliveryMode } from '~~/shared/utils/r2-delivery'
import { probeR2Image, R2ImageProbeError } from '~/utils/r2-image-probe'

const props = defineProps<{
  providerId: number
  config: R2StorageConfig
  previewKey?: string | null
  locked: boolean
}>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()
const current = computed(() => r2DeliveryMode(props.config))
const mode = ref(current.value)
const labels = { proxy: '本站中转', preview: '缩略图直连', direct: '全部直连' }
const domain = ref(props.config.cdnUrl || '')
const dirty = computed(
  () =>
    mode.value !== current.value ||
    (mode.value !== 'proxy' &&
      domain.value.trim() !== (props.config.cdnUrl || '')),
)
const checking = ref(false)
const saving = ref(false)
const error = ref('')
const elapsed = ref<number | null>(null)
const disabled = computed(() => checking.value || saving.value || props.locked)
const modes = computed(() => [
  {
    label: labels.proxy,
    value: 'proxy',
    icon: 'lucide:server',
    disabled: disabled.value,
  },
  {
    label: labels.preview,
    value: 'preview',
    icon: 'lucide:images',
    disabled: disabled.value,
  },
  {
    label: labels.direct,
    value: 'direct',
    icon: 'lucide:globe',
    disabled: disabled.value,
  },
])
useUnsavedChangesGuard(dirty)

watch([mode, domain, () => props.previewKey], () => {
  elapsed.value = null
  error.value = ''
})

const readSettings = () => {
  const parsed = r2DeliverySchema.safeParse({
    deliveryMode: mode.value,
    cdnUrl:
      mode.value !== 'proxy'
        ? domain.value.trim().replace(/\/+$/, '')
        : props.config.cdnUrl || '',
  })
  if (parsed.success) return parsed.data
  error.value = parsed.error.issues[0]?.message || '图片域名无效'
}

async function checkDirect() {
  const settings = readSettings()
  if (!settings || !props.previewKey) return false
  checking.value = true
  elapsed.value = null
  error.value = ''
  try {
    const start = performance.now()
    await probeR2Image(
      r2AssetUrl(props.previewKey, settings.cdnUrl),
      settings.deliveryMode === 'direct',
    )
    elapsed.value = Math.round(performance.now() - start)
    return true
  } catch (failure) {
    if (failure instanceof R2ImageProbeError && failure.code === 'timeout')
      error.value = '测试超过 20 秒，请检查网络后重试。超时不代表跨域配置错误。'
    else if (failure instanceof R2ImageProbeError && failure.code === 'http')
      error.value = `图片域名返回 HTTP ${failure.status}，请检查存储桶绑定、文件路径和访问权限。`
    else if (failure instanceof R2ImageProbeError && failure.code === 'image')
      error.value =
        settings.deliveryMode === 'direct'
          ? '跨域读取成功，但返回内容无法解码为图片，请检查文件是否有效。'
          : '图片无法加载，请检查图片域名、文件和网络。'
    else
      error.value =
        '浏览器未能读取图片，可能是网络或跨域限制。请确认 R2 允许 ' +
        window.location.origin +
        ' 的 GET 请求；修改规则后清除图片域名的 Cloudflare 缓存，再重试。'
    return false
  } finally {
    checking.value = false
  }
}

function resetDelivery() {
  mode.value = current.value
  domain.value = props.config.cdnUrl || ''
}

async function save() {
  if (disabled.value || !dirty.value) return
  const settings = readSettings()
  if (!settings) return
  if (
    mode.value !== 'proxy' &&
    props.previewKey &&
    elapsed.value === null &&
    !(await checkDirect())
  )
    return
  if (props.locked) return
  saving.value = true
  error.value = ''
  try {
    await $fetch('/api/system/settings/storage-config/' + props.providerId, {
      method: 'PATCH',
      body: settings,
    })
    domain.value = settings.cdnUrl
    emit('saved')
    toast.add({
      title: '已切换到' + labels[mode.value],
      color: 'success',
    })
  } catch {
    error.value = '保存失败，请检查 R2 连接后重试。'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form
    class="space-y-4 border-t border-default p-4 sm:p-5"
    @submit.prevent="save"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <h3 class="text-sm font-semibold text-highlighted">图片访问方式</h3>
        <p class="mt-1 break-all text-xs text-muted">
          当前：{{ labels[current] }}
        </p>
      </div>
      <UTabs
        v-model="mode"
        :items="modes"
        :content="false"
        :ui="{ leadingIcon: 'hidden sm:inline-block', trigger: 'px-1 sm:px-3' }"
        size="sm"
        class="w-full sm:w-auto"
        aria-label="图片访问方式"
      />
    </div>
    <template v-if="mode !== 'proxy'">
      <UFormField
        label="R2 公开图片域名"
        required
      >
        <div class="flex flex-col gap-2 sm:flex-row">
          <UInput
            v-model="domain"
            type="url"
            placeholder="https://img.example.com"
            class="min-w-0 w-full sm:flex-1"
            :disabled="disabled"
            required
          />
          <UButton
            v-if="previewKey"
            class="justify-center"
            type="button"
            icon="lucide:radio"
            color="neutral"
            variant="outline"
            :disabled="disabled"
            :loading="checking"
            @click="void checkDirect()"
            >测试直连</UButton
          >
        </div>
      </UFormField>
      <p class="text-xs leading-5 text-muted">
        {{
          mode === 'direct'
            ? '公开照片、缩略图和实况视频都从图片域名加载。'
            : '缩略图从图片域名加载，原图和实况视频经本站中转。'
        }}
        公开桶中的文件可凭链接访问，隐藏照片不能撤销已公开的链接。
      </p>
      <p
        v-if="!previewKey"
        class="text-sm text-warning"
      >
        暂无可测试的公开缩略图，域名尚未验证。
      </p>
      <p
        v-else-if="elapsed !== null"
        class="text-sm text-success"
        role="status"
      >
        {{ mode === 'direct' ? '缩略图跨域读取成功' : '缩略图加载成功' }} ·
        {{ elapsed }} ms
      </p>
    </template>
    <p
      v-if="error"
      class="break-words text-sm text-error"
      role="alert"
    >
      {{ error }}
    </p>
    <div
      v-if="dirty"
      class="flex justify-end gap-2"
    >
      <UButton
        color="neutral"
        variant="ghost"
        type="button"
        :disabled="disabled"
        @click="resetDelivery"
        >撤销</UButton
      >
      <UButton
        type="submit"
        icon="lucide:check"
        :disabled="disabled"
        :loading="saving"
        >保存访问方式</UButton
      >
    </div>
  </form>
</template>

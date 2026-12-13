<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Photo } from '~~/server/utils/db'

const props = defineProps<{
  photo: Photo
  actions: DropdownMenuItem[][]
}>()
const selected = defineModel<boolean>({ default: false })
defineEmits<{ preview: []; edit: [] }>()
const name = computed(
  () =>
    props.photo.title ||
    props.photo.storageKey?.split('/').pop() ||
    props.photo.id,
)
</script>

<template>
  <li
    class="flex min-w-0 items-center gap-2 py-2 pr-1"
    :class="selected && 'bg-primary/5'"
  >
    <UCheckbox
      v-model="selected"
      class="pl-3 py-4 pr-1"
      size="lg"
      :aria-label="'选择 ' + name"
    />
    <button
      type="button"
      class="size-16 shrink-0 overflow-hidden rounded-md bg-muted"
      :aria-label="'预览 ' + name"
      @click="$emit('preview')"
    >
      <img
        v-if="photo.thumbnailUrl || photo.originalUrl"
        :src="photo.thumbnailUrl || photo.originalUrl || undefined"
        loading="lazy"
        class="size-full object-cover"
        alt=""
      />
      <UIcon
        v-else
        name="lucide:image"
        class="size-5 text-muted"
      />
    </button>
    <button
      type="button"
      class="min-w-0 flex-1 space-y-1.5 px-1 text-left"
      :aria-label="'编辑 ' + name"
      @click="$emit('edit')"
    >
      <span class="block truncate text-sm font-medium text-highlighted">{{
        name
      }}</span>
      <span
        class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted"
      >
        <span v-if="photo.dateTaken">{{
          $dayjs(photo.dateTaken).format('YYYY.MM.DD')
        }}</span>
        <span
          v-if="!photo.isVisible"
          class="text-amber-700 dark:text-amber-400"
          >隐藏</span
        >
        <span
          v-if="photo.isFeatured"
          class="text-primary"
          >精选</span
        >
        <span v-if="photo.isLivePhoto">实况</span>
      </span>
    </button>
    <UDropdownMenu
      :items="actions"
      :content="{ align: 'end' }"
    >
      <UButton
        icon="lucide:ellipsis"
        class="size-10 justify-center"
        color="neutral"
        variant="ghost"
        :aria-label="'更多操作 ' + name"
      />
    </UDropdownMenu>
  </li>
</template>

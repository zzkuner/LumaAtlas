<script lang="ts" setup>
const props = withDefaults(
  defineProps<{
    modelValue?: { latitude: number; longitude: number } | null
    zoom?: number
    class?: string
  }>(),
  {
    modelValue: null,
    zoom: 4,
    class: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [{ latitude: number; longitude: number } | null]
  pick: [{ latitude: number; longitude: number }]
}>()

const markerCoordinates = computed<[number, number] | null>(() =>
  props.modelValue
    ? [props.modelValue.longitude, props.modelValue.latitude]
    : null,
)
const center = ref<[number, number]>(markerCoordinates.value ?? [0, 20])
const viewZoom = ref(markerCoordinates.value ? props.zoom : 0)
const { locale } = useI18n()
const searchQuery = ref('')
const searchResults = ref<
  Array<{
    latitude: number
    longitude: number
    displayName: string
    type: string
  }>
>([])
const isSearching = ref(false)
const searchError = ref('')

function pickLocation({ lat, lng }: { lat: number; lng: number }) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    return
  const point = { latitude: lat, longitude: lng }
  emit('update:modelValue', point)
  emit('pick', point)
}

watch(searchQuery, () => {
  searchResults.value = []
  searchError.value = ''
})

const searchLocation = async () => {
  const query = searchQuery.value.trim()
  if (query.length < 2 || isSearching.value) return

  isSearching.value = true
  searchError.value = ''
  try {
    const response = await $fetch<{
      results: Array<{
        latitude: number
        longitude: number
        displayName: string
        type: string
      }>
    }>('/api/map/search', {
      query: {
        q: query,
        language: locale.value,
      },
    })
    if (searchQuery.value.trim() !== query) return
    searchResults.value = response.results
    if (response.results.length === 0) {
      searchError.value = '没有找到匹配的地点'
    }
  } catch {
    if (searchQuery.value.trim() !== query) return
    searchResults.value = []
    searchError.value = '地点搜索暂时不可用，请稍后重试'
  } finally {
    isSearching.value = false
  }
}

const selectSearchResult = (result: {
  latitude: number
  longitude: number
  displayName: string
}) => {
  searchQuery.value = result.displayName
  searchResults.value = []
  searchError.value = ''
  center.value = [result.longitude, result.latitude]
  viewZoom.value = 14
  pickLocation({ lat: result.latitude, lng: result.longitude })
}
</script>

<template>
  <div class="w-full">
    <div
      role="search"
      class="mb-2 flex items-center gap-2"
    >
      <UInput
        v-model="searchQuery"
        class="min-w-0 flex-1"
        icon="lucide:search"
        placeholder="搜索城市、景点或地址"
        autocomplete="off"
        aria-label="搜索拍摄位置"
        @keydown.enter.stop.prevent="!$event.isComposing && searchLocation()"
      />
      <UButton
        type="button"
        @click="searchLocation"
        color="neutral"
        icon="lucide:search"
        label="搜索"
        :loading="isSearching"
        :disabled="searchQuery.trim().length < 2"
      />
    </div>

    <div
      v-if="searchResults.length"
      class="mb-2 overflow-hidden rounded-md border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950"
    >
      <button
        v-for="result in searchResults"
        :key="`${result.latitude}-${result.longitude}-${result.displayName}`"
        type="button"
        class="flex w-full items-start gap-2 border-b border-neutral-100 px-3 py-2 text-left text-sm last:border-b-0 hover:bg-neutral-50 dark:border-neutral-900 dark:hover:bg-neutral-900"
        @click="selectSearchResult(result)"
      >
        <Icon
          name="lucide:map-pin"
          class="mt-0.5 size-4 shrink-0 text-neutral-400"
        />
        <span class="min-w-0 leading-5 text-neutral-700 dark:text-neutral-200">
          {{ result.displayName }}
        </span>
      </button>
    </div>

    <p
      v-else-if="searchError"
      class="mb-2 text-xs text-red-600 dark:text-red-400"
    >
      {{ searchError }}
    </p>

    <div
      :class="['relative h-64 w-full overflow-hidden rounded-md', $props.class]"
    >
      <MapProvider
        class="h-full w-full"
        :map-id="'photo-location-picker'"
        :center="center"
        :zoom="viewZoom"
        :interactive="true"
        :language="locale"
        @pick="pickLocation"
      >
        <MapProviderMarker
          v-if="markerCoordinates"
          :lnglat="markerCoordinates"
        >
          <template #marker>
            <div class="relative">
              <div
                class="absolute inset-0 animate-ping rounded-full bg-primary/40"
              />
              <div
                class="relative size-4 rounded-full border-2 border-white bg-primary shadow"
              />
            </div>
          </template>
        </MapProviderMarker>
      </MapProvider>

      <div
        v-if="!markerCoordinates"
        class="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-neutral-600 dark:text-neutral-400"
      >
        <slot name="empty" />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
withDefaults(
  defineProps<{
    stats?: {
      total: number
      dateRange: { start?: string; end?: string } | null
    }
    dateRangeText?: string
    maxWidth?: string
  }>(),
  {
    dateRangeText: '',
    maxWidth: '1600px',
  },
)

const siteTitle = computed(() => String(getSetting('app:title') || 'LumaAtlas'))
const siteAuthor = computed(() => String(getSetting('app:author') || ''))
const siteSlogan = computed(() => String(getSetting('app:slogan') || ''))
const siteDescription = computed(() =>
  String(getSetting('app:description') || ''),
)
const avatarUrl = computed(() => String(getSetting('app:avatarUrl') || ''))
const showAuthorIntro = computed(
  () => getSetting('app:appearance.home.showAuthorIntro') !== false,
)
const showSlogan = computed(
  () => getSetting('app:appearance.home.showSlogan') !== false,
)
const showStats = computed(
  () => getSetting('app:appearance.home.showStats') !== false,
)
const introTitle = computed(() =>
  siteAuthor.value.trim() === siteTitle.value.trim()
    ? ''
    : siteAuthor.value.trim(),
)
const introCopy = computed(() =>
  showSlogan.value ? siteSlogan.value || siteDescription.value : '',
)
const hasIntro = computed(
  () =>
    showAuthorIntro.value &&
    !!(introTitle.value || introCopy.value || avatarUrl.value),
)
</script>

<template>
  <section
    v-if="hasIntro || showStats"
    class="w-full"
  >
    <div
      class="mx-auto px-3 sm:px-5 lg:px-7"
      :class="hasIntro ? 'pt-5 pb-4 sm:py-6' : 'pt-3 pb-2 sm:py-4'"
      :style="{ maxWidth }"
    >
      <div
        class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <div
          v-if="hasIntro"
          class="flex min-w-0 items-center gap-4"
        >
          <img
            v-if="avatarUrl"
            :src="avatarUrl"
            :alt="introTitle || siteTitle"
            class="size-10 shrink-0 rounded-full object-cover sm:size-12"
          />
          <div class="min-w-0">
            <p
              v-if="introTitle"
              class="font-brand truncate text-xl font-normal text-neutral-950 sm:text-2xl dark:text-white"
              :style="{ fontFamily: 'var(--la-heading-font)' }"
            >
              {{ introTitle }}
            </p>
            <p
              v-if="introCopy"
              class="line-clamp-2 max-w-2xl font-display text-base leading-6 text-neutral-600 dark:text-neutral-400"
            >
              {{ introCopy }}
            </p>
          </div>
        </div>

        <p
          v-if="showStats"
          class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-muted tabular-nums sm:text-sm"
        >
          <template v-if="stats?.total">
            <span
              v-if="dateRangeText"
              class="inline-flex items-center gap-2"
            >
              <UIcon
                name="lucide:calendar-days"
                class="size-4 shrink-0"
                aria-hidden="true"
              />
              {{ dateRangeText }}
            </span>
            <span
              class="whitespace-nowrap"
              :class="dateRangeText && 'border-l border-default pl-3'"
              >{{
                $t('plural.photo', { count: stats.total }, stats.total)
              }}</span
            >
          </template>
          <template v-else>{{ $t('ui.stats.noPhotosTip') }}</template>
        </p>
      </div>
    </div>
  </section>
</template>

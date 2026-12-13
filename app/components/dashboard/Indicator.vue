<script lang="ts" setup>
import { isNil } from 'es-toolkit'

const props = withDefaults(
  defineProps<{
    title?: string
    value?: string | number
    icon?: string
    color?: keyof typeof colorSchemes
    active?: boolean
    clickable?: boolean
  }>(),
  {
    title: undefined,
    value: undefined,
    icon: undefined,
    color: 'blue',
    active: undefined,
    clickable: false,
  },
)

const emit = defineEmits<{
  click: []
}>()

const colorSchemes = {
  blue: {
    icon: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  },
  green: {
    icon: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  purple: {
    icon: 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  },
  orange: {
    icon: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
  red: {
    icon: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  gray: {
    icon: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300',
  },
  yellow: {
    icon: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300',
  },
}

const currentScheme = computed(() => colorSchemes[props.color])
</script>

<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    :aria-pressed="active"
    :class="[
      'min-w-0 w-full rounded-lg border px-3 py-3 text-left sm:px-5 sm:py-4',
      active ? 'border-primary bg-primary/5' : 'border-default bg-default',
      clickable &&
        'cursor-pointer transition-colors hover:border-primary/60 focus-visible:outline-primary',
    ]"
    @click="clickable ? emit('click') : undefined"
  >
    <span class="flex items-center gap-2 text-xs font-medium text-muted">
      <span
        v-if="icon"
        class="grid size-7 shrink-0 place-items-center rounded-md"
        :class="currentScheme.icon"
      >
        <UIcon
          :name="icon"
          class="size-4"
        />
      </span>
      {{ title }}
      <UIcon
        v-if="clickable"
        :name="active ? 'lucide:check' : 'lucide:chevron-right'"
        class="ml-auto size-3.5 shrink-0"
      />
    </span>
    <span
      v-if="!isNil(value)"
      class="mt-2 block text-xl font-semibold tabular-nums text-highlighted sm:text-2xl"
    >
      {{ value }}
    </span>
  </component>
</template>

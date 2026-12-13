<script lang="ts" setup>
import type { NavigationMenuItem } from '@nuxt/ui'

const route = useRoute()
const router = useRouter()
const { loggedIn, user, clear } = useUserSession()
const settingsStore = useSettingsStore()

const appTitle = computed(() => {
  const value = settingsStore.getSetting('app:title')
  return value ? String(value) : $t('title.dashboard')
})
const appLogo = computed(() => {
  const value = settingsStore.getSetting('app:logoUrl')
  return value ? String(value) : ''
})

const overviewNav = computed<NavigationMenuItem[]>(() => [
  {
    label: $t('title.dashboard'),
    icon: 'lucide:layout-dashboard',
    to: '/dashboard',
    exact: true,
  },
])

const contentNav = computed<NavigationMenuItem[]>(() => [
  {
    label: $t('title.photos'),
    icon: 'lucide:image',
    to: '/dashboard/photos',
  },
  {
    label: $t('title.albums'),
    icon: 'lucide:images',
    to: '/dashboard/albums',
  },
  {
    label: $t('title.storageImport'),
    icon: 'lucide:image-plus',
    to: '/dashboard/import',
  },
])

const operationsNav = computed<NavigationMenuItem[]>(() => [
  {
    label: $t('title.queue'),
    icon: 'lucide:list-checks',
    to: '/dashboard/queue',
  },
  {
    label: $t('title.logs'),
    icon: 'lucide:file-clock',
    to: '/dashboard/logs',
  },
  {
    label: $t('title.backup'),
    icon: 'lucide:archive-restore',
    to: '/dashboard/backup',
  },
])

const settingsNav = computed<NavigationMenuItem[]>(() => [
  {
    label: $t('title.siteAdministration'),
    icon: 'lucide:sliders-horizontal',
    defaultOpen: route.path.startsWith('/dashboard/settings'),
    children: [
      {
        label: $t('title.generalSettings'),
        icon: 'lucide:sliders-horizontal',
        to: '/dashboard/settings/general',
      },
      {
        label: $t('title.publishingSettings'),
        icon: 'lucide:rss',
        to: '/dashboard/settings/publishing',
      },
      {
        label: $t('title.storageSettings'),
        icon: 'lucide:database',
        to: '/dashboard/settings/storage',
      },
      {
        label: $t('title.privacySettings'),
        icon: 'lucide:shield-check',
        to: '/dashboard/settings/privacy',
      },
      {
        label: '安全与登录',
        icon: 'lucide:fingerprint',
        to: '/dashboard/settings/security',
      },
      {
        label: $t('title.mapAndLocation'),
        icon: 'lucide:map-pin',
        to: '/dashboard/settings/map',
      },
      {
        label: $t('title.systemSettings'),
        icon: 'lucide:cpu',
        to: '/dashboard/settings/system',
      },
    ],
  },
])

const showSettings = ref(false)
const mobileTabs = [
  { label: '概览', icon: 'lucide:layout-dashboard', to: '/dashboard' },
  { label: '照片', icon: 'lucide:image', to: '/dashboard/photos' },
  { label: '相册', icon: 'lucide:images', to: '/dashboard/albums' },
  { label: '任务', icon: 'lucide:list-checks', to: '/dashboard/queue' },
]
function isCurrent(to: string) {
  return (
    route.path === to ||
    (to !== '/dashboard' && route.path.startsWith(to + '/'))
  )
}

useHead({
  bodyAttrs: { class: 'dashboard-mode' },
  title: $t('title.dashboard'),
  titleTemplate: (title) => `${title ? `${title} | ` : ''}${appTitle.value}`,
})

const handleLogin = () => {
  router.push({
    path: '/signin',
    query: { redirect: route.fullPath },
  })
}

const handleLogout = async () => {
  await $fetch('/api/logout')
  await clear()
  await router.push('/signin')
}

const userMenuItems = computed(() => [
  {
    label: $t('ui.action.home.tooltip'),
    icon: 'lucide:external-link',
    to: '/',
  },
  {
    label: $t('ui.action.logout.tooltip'),
    icon: 'lucide:log-out',
    color: 'error' as const,
    onSelect: handleLogout,
  },
])
</script>

<template>
  <!-- TODO: unified error page -->
  <div
    v-if="!loggedIn || !user?.isAdmin"
    class="flex h-svh flex-col items-center justify-center gap-4 bg-neutral-50 px-4 dark:bg-neutral-950"
  >
    <Icon
      name="lucide:triangle-alert"
      class="size-12 text-primary"
    />
    <p class="text-center text-neutral-500">
      {{ !loggedIn ? '请登录后进入管理后台' : '当前账号没有后台管理权限' }}
    </p>
    <div class="flex items-center gap-2">
      <UButton
        v-if="!loggedIn"
        @click="handleLogin"
      >
        登录
      </UButton>
      <template v-else>
        <UButton
          to="/"
          color="neutral"
          variant="outline"
          icon="lucide:arrow-left"
        >
          返回首页
        </UButton>
        <UButton
          color="neutral"
          variant="ghost"
          icon="lucide:log-out"
          @click="handleLogout"
        >
          退出登录
        </UButton>
      </template>
    </div>
  </div>
  <UDashboardGroup
    v-else
    unit="rem"
    class="lumaatlas-dashboard min-w-0 overflow-hidden"
  >
    <UDashboardSidebar
      id="luma-workspace-sidebar"
      resizable
      collapsible
      mode="drawer"
      :min-size="13"
      :max-size="19"
      class="dashboard-rail bg-white dark:bg-neutral-950"
      :ui="{
        header: 'h-15 border-b border-neutral-200 dark:border-neutral-800',
        body: 'py-4',
        footer: 'border-t border-neutral-200 dark:border-neutral-800',
      }"
      :toggle="{
        color: 'neutral',
        variant: 'ghost',
        class: 'rounded-md',
      }"
    >
      <template #toggle>
        <UDashboardSidebarToggle variant="soft" />
      </template>

      <template #header="{ collapsed }">
        <div
          v-if="!collapsed"
          class="flex min-w-0 items-center gap-2.5"
        >
          <img
            v-if="appLogo"
            :src="appLogo"
            :alt="appTitle"
            class="size-8 shrink-0 rounded-full object-contain"
          />
          <span
            v-else
            class="flex size-8 shrink-0 items-center justify-center text-highlighted"
          >
            <Icon
              name="lucide:aperture"
              class="size-6"
            />
          </span>
          <div class="flex flex-col overflow-hidden">
            <NuxtLink
              to="/"
              class="font-brand line-clamp-1 text-xl font-normal"
            >
              {{ appTitle }}
            </NuxtLink>
          </div>
        </div>
        <img
          v-else-if="appLogo"
          :src="appLogo"
          :alt="appTitle"
          class="mx-auto size-8 rounded-full object-contain"
        />
        <span
          v-else
          class="mx-auto flex size-8 items-center justify-center text-highlighted"
        >
          <Icon
            name="lucide:aperture"
            class="size-6"
          />
        </span>
      </template>

      <template #default="{ collapsed }">
        <div class="space-y-5">
          <UNavigationMenu
            :collapsed="collapsed"
            :items="overviewNav"
            orientation="vertical"
          />

          <div>
            <p
              v-if="!collapsed"
              class="mb-1.5 px-2 text-xs font-medium text-neutral-400"
            >
              内容
            </p>
            <div
              v-else
              class="mx-2 mb-3 border-t border-neutral-200 dark:border-neutral-800"
            />
            <UNavigationMenu
              :collapsed="collapsed"
              :items="contentNav"
              orientation="vertical"
            />
          </div>

          <div>
            <p
              v-if="!collapsed"
              class="mb-1.5 px-2 text-xs font-medium text-neutral-400"
            >
              运行
            </p>
            <div
              v-else
              class="mx-2 mb-3 border-t border-neutral-200 dark:border-neutral-800"
            />
            <UNavigationMenu
              :collapsed="collapsed"
              :items="operationsNav"
              orientation="vertical"
            />
          </div>

          <div>
            <p
              v-if="!collapsed"
              class="mb-1.5 px-2 text-xs font-medium text-neutral-400"
            >
              系统
            </p>
            <div
              v-else
              class="mx-2 mb-3 border-t border-neutral-200 dark:border-neutral-800"
            />
            <UNavigationMenu
              :collapsed="collapsed"
              :key="String(route.path.startsWith('/dashboard/settings'))"
              :items="settingsNav"
              orientation="vertical"
            />
          </div>
        </div>
      </template>

      <template #footer="{ collapsed }">
        <UDropdownMenu
          :items="userMenuItems"
          :content="{ side: 'top', align: 'start' }"
        >
          <UButton
            :avatar="{
              src: user?.avatar || '',
              alt: user?.username || user?.email || 'User Avatar',
              icon: 'lucide:user-round',
            }"
            :label="collapsed ? undefined : user?.username || 'User'"
            :trailing-icon="collapsed ? undefined : 'lucide:chevrons-up-down'"
            size="lg"
            color="neutral"
            variant="ghost"
            class="w-full rounded-md"
            :block="collapsed"
          />
        </UDropdownMenu>
      </template>
    </UDashboardSidebar>

    <div class="dashboard-workspace flex min-h-0 min-w-0 flex-1 flex-col">
      <slot />
      <nav
        class="dashboard-dock grid shrink-0 grid-cols-5 border-t border-default bg-default lg:hidden"
        aria-label="后台快捷导航"
      >
        <NuxtLink
          v-for="tab in mobileTabs"
          :key="tab.to"
          :to="tab.to"
          class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-[12px] font-medium"
          :class="isCurrent(tab.to) ? 'text-primary' : 'text-muted'"
          :aria-current="isCurrent(tab.to) ? 'page' : undefined"
        >
          <UIcon
            :name="tab.icon"
            class="size-5"
          />
          {{ tab.label }}
        </NuxtLink>
        <UDrawer
          v-model:open="showSettings"
          title="站点设置"
        >
          <button
            type="button"
            class="flex min-h-14 flex-col items-center justify-center gap-1 text-[12px] font-medium"
            :class="
              route.path.startsWith('/dashboard/settings/')
                ? 'text-primary'
                : 'text-muted'
            "
          >
            <UIcon
              name="lucide:settings-2"
              class="size-5"
            />
            设置
          </button>
          <template #body>
            <div class="divide-y divide-default pb-2">
              <NuxtLink
                v-for="item in settingsNav[0]?.children"
                :key="item.label"
                :to="item.to"
                class="flex min-h-12 items-center gap-3 text-sm"
                active-class="text-primary"
                @click="showSettings = false"
              >
                <UIcon
                  v-if="item.icon"
                  :name="item.icon"
                  class="size-5"
                />
                {{ item.label }}
                <UIcon
                  name="lucide:chevron-right"
                  class="ml-auto size-4 text-dimmed"
                />
              </NuxtLink>
            </div>
          </template>
        </UDrawer>
      </nav>
    </div>
  </UDashboardGroup>
</template>

<style>
body.dashboard-mode {
  --ui-primary: #116858;
  --ui-color-primary-500: #138473;
  --ui-color-primary-600: #116858;
  --ui-color-primary-700: #11594e;
  --ui-header-height: 3.75rem;
}
.dark body.dashboard-mode {
  --ui-primary: #69d7bb;
}
.lumaatlas-dashboard {
  background: #f5f7f6;
  font-family: var(--font-sans);
}
.dark .lumaatlas-dashboard {
  background: #111514;
}
.dashboard-rail nav [data-slot='link'] {
  min-height: 2.4rem;
  gap: 0.65rem;
  font-size: 0.9rem;
}
.dashboard-rail nav [data-slot='link'][aria-current='page']::before {
  background-color: color-mix(in srgb, var(--ui-primary) 9%, transparent);
}
.dashboard-rail nav [data-slot='link'][aria-current='page'] {
  color: var(--ui-primary);
  font-weight: 600;
}
.dashboard-rail nav [data-slot='linkLeadingIcon'] {
  width: 1.1rem;
  height: 1.1rem;
}
.dashboard-rail
  nav
  :is(a, button):not([aria-current='page'])
  > [data-slot='linkLeadingIcon'] {
  color: var(--ui-text-muted);
}
.dashboard-workspace > [data-slot='root'] {
  min-height: 0;
  min-width: 0;
}
.dashboard-workspace > [data-slot='root'] > [data-slot='body'] {
  min-width: 0;
  overscroll-behavior-y: contain;
}
.dashboard-workspace :is(pre, code) {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.dashboard-dock {
  padding-bottom: env(safe-area-inset-bottom);
}
@media (max-width: 1023px) {
  .dashboard-mode ol[data-slot='viewport'] {
    bottom: calc(4.25rem + env(safe-area-inset-bottom));
  }
  .dashboard-mode:has(#site-settings) ol[data-slot='viewport'] {
    bottom: calc(8rem + env(safe-area-inset-bottom));
  }
}
.dashboard-dock [aria-current='page'] {
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--ui-primary) 8%, transparent),
    transparent
  );
}
.dashboard-mode [data-slot='footer'] {
  min-width: 0;
}
@media (max-width: 639px) {
  .dashboard-workspace > [data-slot='root'] > [data-slot='body'] {
    padding: 0.875rem;
    gap: 0.875rem;
  }
  .dashboard-mode {
    --ui-header-height: 3.375rem;
  }
  .dashboard-mode [role='dialog'] [data-slot='footer'] {
    padding-bottom: max(1rem, env(safe-area-inset-bottom));
    flex-wrap: wrap;
  }
  .dashboard-workspace [data-slot='right'] {
    gap: 0.25rem;
  }
}
</style>

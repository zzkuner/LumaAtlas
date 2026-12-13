<script lang="ts" setup>
import {
  ABOUT_LINK_OPTIONS,
  normalizeAboutLinks,
  type AboutLinkId,
  type AboutLinkSetting,
} from '~~/shared/utils/about-links'

definePageMeta({
  layout: 'dashboard',
})

useHead({
  title: $t('title.generalSettings'),
})

const colorMode = useColorMode()
const { photos } = usePhotos()

const { fields, state, submit, loading, error, fetchFields, reset } =
  useSettingsForm('app')

const appFields = computed(() =>
  fields.value.filter((f) => !f.key.startsWith('appearance.')),
)

const contentAppearanceKeys = new Set([
  'appearance.about.showAuthor',
  'appearance.about.showAvatar',
  'appearance.home.socialLinks',
  'appearance.footer.enabled',
  'appearance.footer.text',
  'appearance.footer.showIcp',
  'appearance.footer.icpNumber',
])
const legacyAppearanceKeys = new Set(['appearance.home.footerText'])
const contentAppearanceFields = computed(() =>
  fields.value.filter((field) => contentAppearanceKeys.has(field.key)),
)

const identityFields = computed(() =>
  appFields.value.filter((field) =>
    ['title', 'slogan', 'description', 'logoUrl'].includes(field.key),
  ),
)

const aboutFields = computed(() =>
  appFields.value.filter((field) =>
    ['author', 'avatarUrl', 'aboutLead', 'aboutText'].includes(field.key),
  ),
)

const appearanceFields = computed(() =>
  fields.value.filter(
    (field) =>
      field.key.startsWith('appearance.') &&
      !contentAppearanceKeys.has(field.key) &&
      !legacyAppearanceKeys.has(field.key),
  ),
)

const themeFields = computed(() =>
  appearanceFields.value.filter((f) => f.key === 'appearance.theme'),
)

const sameValue = (left: any, right: any) =>
  JSON.stringify(left ?? null) === JSON.stringify(right ?? null)

const getDefaultFieldValue = (field: (typeof fields.value)[number]) =>
  field.value ?? field.defaultValue ?? null

const contentFields = computed(() => [
  ...appFields.value,
  ...contentAppearanceFields.value,
])

const tabs = [
  { label: '站点', value: 'site' },
  { label: '首页', value: 'home' },
  { label: '关于', value: 'about' },
  { label: '页脚', value: 'footer' },
]
const tab = ref('site')
const changes = computed(() =>
  getChangedSettingFields(state, [
    ...contentFields.value,
    ...appearanceFields.value,
  ]),
)
const isDirty = computed(() => Object.keys(changes.value).length > 0)
useUnsavedChangesGuard(isDirty)

const isAppearanceDefault = computed(() =>
  appearanceFields.value.every((field) =>
    sameValue(state[field.key], field.defaultValue ?? null),
  ),
)

const previewPhotos = computed(() =>
  photos.value.filter((photo) => photo.thumbnailUrl).slice(0, 8),
)

const restoreAppearanceDefaults = () => {
  if (!window.confirm('将首页布局和主题恢复为默认值？保存设置后生效。')) return
  appearanceFields.value.forEach((field) => {
    state[field.key] = field.defaultValue ?? null
  })
}

const updateAppearanceSetting = (key: string, value: unknown) => {
  state[key] = value
}

const socialLinks = computed(() =>
  normalizeAboutLinks(state['appearance.home.socialLinks']),
)

const updateSocialLink = (
  key: AboutLinkId,
  changes: Partial<AboutLinkSetting>,
) => {
  const current = state['appearance.home.socialLinks']
  const stored =
    current && typeof current === 'object' && !Array.isArray(current)
      ? (current as Record<string, unknown>)
      : {}
  const previous = socialLinks.value[key]
  const next = { ...previous, ...changes }
  if (changes.url !== undefined) {
    if (!changes.url.trim()) next.enabled = false
    else if (!previous.url) next.enabled = true
  }
  state['appearance.home.socialLinks'] = {
    ...stored,
    [key]: next,
  }
}

const saveSettings = async () => {
  if (!isDirty.value || loading.value) return
  const data = changes.value
  try {
    await submit(data)
    if (data['appearance.theme'] && state['appearance.theme']) {
      colorMode.preference = state['appearance.theme']
    }
  } catch {
    // useSettingsForm reports the failure and keeps the draft.
  }
}
</script>

<template>
  <UDashboardPanel class="min-w-0 overflow-hidden">
    <template #header>
      <UDashboardNavbar :title="$t('title.generalSettings')">
        <template #right>
          <span
            v-if="isDirty"
            class="flex items-center gap-1.5 text-xs text-muted"
            role="status"
          >
            <span class="size-1.5 rounded-full bg-amber-500" />未保存
          </span>
        </template>
      </UDashboardNavbar>
      <div class="shrink-0 border-b border-default bg-default px-3 sm:px-6">
        <UTabs
          v-model="tab"
          :content="false"
          :items="tabs"
          variant="link"
          class="mx-auto w-full max-w-5xl"
          :ui="{
            list: 'w-full sm:w-fit',
            trigger: 'min-h-11 flex-1 px-2 sm:px-5',
          }"
        />
      </div>
    </template>

    <template #body>
      <div class="mx-auto w-full max-w-5xl min-w-0">
        <div
          v-if="!fields.length && loading"
          class="space-y-5"
        >
          <USkeleton
            v-for="i of 4"
            :key="i"
            class="h-16 w-full"
          />
        </div>
        <div
          v-else-if="!fields.length && error"
          class="flex flex-wrap items-center gap-3"
        >
          设置加载失败
          <UButton
            variant="soft"
            icon="lucide:refresh-cw"
            @click="
              async () => {
                await fetchFields()
              }
            "
            >重试</UButton
          >
        </div>
        <UForm
          v-else
          id="site-settings"
          :state="state"
          :disabled="loading"
          @submit="saveSettings"
        >
          <fieldset
            :key="tab"
            :disabled="loading"
            :inert="loading"
            class="min-w-0 rounded-lg border border-default bg-default px-4 sm:px-6"
          >
            <section
              v-if="tab === 'site'"
              class="space-y-5 py-5"
            >
              <div>
                <h4 class="text-sm font-semibold">站点标识</h4>
                <p class="mt-1 text-sm text-neutral-500">
                  网站名称、简介与 Logo。Logo 留空时前台自动使用站点图标。
                </p>
              </div>
              <SettingField
                v-for="field in identityFields"
                :key="field.key"
                :field="field"
                :model-value="state[field.key]"
                @update:model-value="(val) => (state[field.key] = val)"
              />
            </section>

            <section
              v-else-if="tab === 'about'"
              class="space-y-5 py-5"
            >
              <div>
                <h4 class="text-sm font-semibold">关于页面</h4>
                <p class="mt-1 text-sm text-neutral-500">
                  这里设置作者信息和外部链接。首页是否展示简介可在“首页”中调整。
                </p>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <label
                  class="flex items-center justify-between gap-3 border-b border-neutral-200 py-3 text-sm dark:border-neutral-800"
                >
                  <span>显示作者名称</span>
                  <USwitch
                    :model-value="
                      state['appearance.about.showAuthor'] !== false
                    "
                    @update:model-value="
                      state['appearance.about.showAuthor'] = $event
                    "
                  />
                </label>
                <label
                  class="flex items-center justify-between gap-3 border-b border-neutral-200 py-3 text-sm dark:border-neutral-800"
                >
                  <span>显示作者头像</span>
                  <USwitch
                    :model-value="
                      state['appearance.about.showAvatar'] !== false
                    "
                    @update:model-value="
                      state['appearance.about.showAvatar'] = $event
                    "
                  />
                </label>
              </div>
              <SettingField
                v-for="field in aboutFields"
                :key="field.key"
                :field="field"
                :model-value="state[field.key]"
                @update:model-value="(val) => (state[field.key] = val)"
              />

              <div
                class="border-t border-neutral-200 pt-5 dark:border-neutral-800"
              >
                <h5 class="text-sm font-medium">外部链接</h5>
                <p class="mt-1 text-sm text-neutral-500">
                  每条链接可以单独命名和显示；未填写地址时不会出现在前台。
                </p>
                <SettingAboutLinkEditor
                  v-for="option in ABOUT_LINK_OPTIONS"
                  :key="option.id"
                  :id="option.id"
                  :label="option.label"
                  :icon="option.icon"
                  :value="socialLinks[option.id]"
                  @change="updateSocialLink"
                />
              </div>
            </section>

            <section
              v-else-if="tab === 'footer'"
              class="space-y-5 py-5"
            >
              <div>
                <h4 class="text-sm font-semibold">全站页脚</h4>
                <p class="mt-1 text-sm text-neutral-500">
                  固定显示在公开页面内容结束处，不参与首页模块排序。
                </p>
              </div>

              <label
                class="flex items-center justify-between gap-4 border-y border-neutral-200 py-3 text-sm dark:border-neutral-800"
              >
                <span>
                  <span class="block font-medium">显示全站页脚</span>
                  <span class="mt-1 block text-xs text-neutral-500"
                    >关闭后隐藏版权文案和备案信息。</span
                  >
                </span>
                <USwitch
                  class="shrink-0"
                  :model-value="state['appearance.footer.enabled'] !== false"
                  @update:model-value="
                    state['appearance.footer.enabled'] = $event
                  "
                />
              </label>

              <UFormField
                label="页脚文案"
                description="留空时自动显示当前年份和网站名称。"
              >
                <UTextarea
                  :rows="2"
                  :model-value="String(state['appearance.footer.text'] || '')"
                  @update:model-value="
                    state['appearance.footer.text'] = String($event)
                  "
                />
              </UFormField>

              <label
                class="flex items-center justify-between gap-4 border-y border-neutral-200 py-3 text-sm dark:border-neutral-800"
              >
                <span>
                  <span class="block font-medium">显示备案信息</span>
                  <span class="mt-1 block text-xs text-neutral-500"
                    >显示后链接至工信部备案查询网站。</span
                  >
                </span>
                <USwitch
                  class="shrink-0"
                  :model-value="state['appearance.footer.showIcp'] === true"
                  @update:model-value="
                    state['appearance.footer.showIcp'] = $event
                  "
                />
              </label>

              <UFormField label="备案号">
                <UInput
                  class="w-full"
                  placeholder="粤ICP备XXXXXXXX号"
                  :disabled="state['appearance.footer.showIcp'] !== true"
                  :model-value="
                    String(state['appearance.footer.icpNumber'] || '')
                  "
                  @update:model-value="
                    state['appearance.footer.icpNumber'] = String($event)
                  "
                />
              </UFormField>
            </section>
            <section
              v-else
              class="py-5"
            >
              <div class="space-y-5">
                <div>
                  <h4
                    class="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
                  >
                    基础主题
                  </h4>
                  <p
                    class="mt-1 text-sm text-neutral-600 dark:text-neutral-400"
                  >
                    设置站点默认明暗主题，访客仍可在前台临时切换。
                  </p>
                </div>
                <SettingField
                  v-for="field in themeFields"
                  :key="field.key"
                  :field="field"
                  :model-value="state[field.key]"
                  @update:model-value="(val) => (state[field.key] = val)"
                />
              </div>

              <div
                class="mt-7 border-t border-neutral-200 pt-6 dark:border-neutral-800"
              >
                <div>
                  <h4
                    class="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
                  >
                    首页展示
                  </h4>
                  <p
                    class="mt-1 text-sm text-neutral-600 dark:text-neutral-400"
                  >
                    按内容来源、导航、布局、信息和视觉顺序调整公开首页。
                  </p>
                </div>

                <SettingThemeEditor
                  class="mt-6"
                  :settings="state"
                  :title="String(state.title || 'LumaAtlas')"
                  :author="String(state.author || '')"
                  :slogan="String(state.slogan || '')"
                  :description="String(state.description || '')"
                  :avatar-url="String(state.avatarUrl || '')"
                  :photos="previewPhotos"
                  @change="updateAppearanceSetting"
                />
              </div>
            </section>
          </fieldset>
        </UForm>
      </div>
    </template>

    <template #footer>
      <div
        v-if="fields.length"
        class="shrink-0 border-t border-default bg-default px-3 py-2 sm:px-6 sm:py-3"
      >
        <div
          class="mx-auto flex max-w-5xl items-center justify-end gap-1 sm:gap-3"
        >
          <UButton
            v-if="tab === 'home'"
            color="neutral"
            variant="ghost"
            class="mr-auto min-h-10 px-2 text-xs sm:text-sm"
            :disabled="loading || isAppearanceDefault"
            @click="restoreAppearanceDefaults"
            >恢复默认</UButton
          >
          <UButton
            color="neutral"
            variant="ghost"
            class="min-h-10 px-2 text-xs sm:text-sm"
            :disabled="loading || !isDirty"
            @click="reset"
            >撤销改动</UButton
          >
          <UButton
            type="submit"
            form="site-settings"
            icon="lucide:check"
            class="min-h-10 px-3 text-xs sm:text-sm"
            :disabled="!isDirty || loading"
            :loading="loading"
            >保存设置</UButton
          >
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>

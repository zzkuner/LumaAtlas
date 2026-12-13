<script lang="ts" setup>
import type { AttributionControlOptions, StyleSpecification } from 'maplibre-gl'
import { setWorkerUrl } from 'maplibre-gl'
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { MglMap } from '@indoorequal/vue-maplibre-gl'
import { twMerge } from 'tailwind-merge'
import type { MapboxMap, MapInstance, MaplibreMap } from '~~/shared/types/map'

import ChronoFrameLightStyle from '~/assets/mapStyles/chronoframe_light.json'
import ChronoFrameDarkStyle from '~/assets/mapStyles/chronoframe_dark.json'

// Vite prebundles the map module away from its sibling worker file.
if (import.meta.client) setWorkerUrl(mapWorkerUrl)

withDefaults(
  defineProps<{
    class?: string
    mapId?: string
    center?: [number, number]
    zoom?: number
    interactive?: boolean
    attributionControl?: false | AttributionControlOptions
    language?: string
  }>(),
  {
    class: undefined,
    mapId: undefined,
    center: undefined,
    zoom: 2,
    interactive: true,
    attributionControl: () => ({ compact: true }),
    language: undefined,
  },
)

const emit = defineEmits<{
  load: [map: MapInstance]
  zoom: []
  pick: [point: { lng: number; lat: number }]
  error: []
}>()

const colorMode = useColorMode()

const mapConfig = computed(() => {
  const config = getSetting('map')
  return typeof config === 'object' && config ? config : {}
})

const provider = computed(() => mapConfig.value.provider || 'maplibre')
const mapStyle = computed(() => {
  if (provider.value === 'mapbox') {
    return mapConfig.value['mapbox.style'] || `mapbox://styles/mapbox/standard`
  } else {
    const configuredStyle = String(
      mapConfig.value['maplibre.style'] || '',
    ).trim()
    if (configuredStyle) {
      return configuredStyle
    }

    const maptilerToken = String(mapConfig.value['maplibre.token'] || '').trim()
    if (!maptilerToken) {
      return 'https://tiles.openfreemap.org/styles/liberty'
    }

    const styleConfig =
      colorMode.value === 'dark' ? ChronoFrameDarkStyle : ChronoFrameLightStyle
    return {
      ...styleConfig,
      sources: {
        openmaptiles: {
          ...styleConfig.sources?.openmaptiles,
          url: `https://api.maptiler.com/tiles/v3-openmaptiles/tiles.json?key=${maptilerToken}`,
        },
      },
      glyphs: `https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=${maptilerToken}`,
    } as unknown as StyleSpecification
  }
})
</script>

<template>
  <div :class="twMerge('w-full h-full', $props.class)">
    <ClientOnly>
      <MglMap
        v-if="provider === 'maplibre'"
        class="w-full h-full"
        :map-key="mapId"
        :map-style="mapStyle as StyleSpecification"
        :center
        :zoom
        :interactive
        :attribution-control
        @map:load="emit('load', $event.map as MaplibreMap)"
        @map:zoom="emit('zoom')"
        @map:click="emit('pick', $event.event.lngLat.wrap())"
        @map:error="emit('error')"
      >
        <slot />
      </MglMap>
      <MapDirectMapbox
        v-else
        class="w-full h-full"
        :access-token="String(mapConfig['mapbox.token'] || '')"
        :map-style="mapStyle"
        :center
        :zoom
        :interactive
        :attribution-control
        :language
        :config="{
          basemap: {
            lightPreset: $colorMode.value === 'dark' ? 'night' : 'day',
            colorThemes: 'faded',
          },
        }"
        @load="emit('load', $event as MapboxMap)"
        @zoom="emit('zoom')"
        @pick="emit('pick', $event)"
        @error="emit('error')"
      >
        <slot />
      </MapDirectMapbox>
    </ClientOnly>
  </div>
</template>

<style scoped></style>

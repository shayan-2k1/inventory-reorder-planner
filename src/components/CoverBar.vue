<script setup lang="ts">
import { computed } from 'vue'
import type { Plan } from '../store'

// Shows stock position against the reorder point on a shared scale.
const props = defineProps<{ p: Plan; max?: number }>()
const scaleMax = computed(() => props.max ?? Math.max(props.p.rop * 2.2, props.p.position * 1.05, 1))
const pct = (v: number) => `${Math.min(100, (v / scaleMax.value) * 100)}%`
const tone = computed(() => (props.p.status === 'Stockout risk' ? 'red' : props.p.status === 'Reorder now' ? 'amber' : props.p.status === 'Overstock' ? 'blue' : 'green'))
</script>

<template>
  <span class="cover" :title="`Stock position ${p.position.toFixed(0)} · reorder point ${p.rop.toFixed(0)}`">
    <span :class="['cover-fill', tone]" :style="{ width: pct(p.position) }" />
    <span class="cover-rop" :style="{ left: pct(p.rop) }" />
  </span>
</template>

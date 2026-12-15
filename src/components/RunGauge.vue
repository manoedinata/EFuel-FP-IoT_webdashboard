<script setup>
import { computed } from 'vue';
import { rec, progressOf } from '../recorder.js';
import { PHASE } from '../labels.js';

// A 200° ring of ticks, open at the bottom, lit up to the run's progress.
const TICKS = 30;
const ticks = Array.from({ length: TICKS }, (_, i) => {
  const a = ((170 + (i * 200) / (TICKS - 1)) * Math.PI) / 180;
  const at = (r) => [(120 + r * Math.cos(a)).toFixed(1), (120 + r * Math.sin(a)).toFixed(1)];
  const [x1, y1] = at(80);
  const [x2, y2] = at(108);
  return { x1, y1, x2, y2 };
});

const progress = computed(() => (rec.run ? progressOf(rec.run, rec.now) : 0));
const lit = computed(() => Math.round(progress.value * TICKS));
</script>

<template>
  <svg
    class="run-gauge"
    viewBox="0 0 240 150"
    role="img"
    :aria-label="rec.run ? `Rekaman ${Math.round(progress * 100)}% selesai` : 'Tidak sedang merekam'"
  >
    <line v-for="(t, i) in ticks" :key="i" v-bind="t" :class="{ lit: i < lit }" />
    <text x="120" y="122" text-anchor="middle" class="run-gauge-value">
      {{ rec.run ? `${Math.round(progress * 100)}%` : '—' }}
    </text>
    <text x="120" y="144" text-anchor="middle" class="run-gauge-caption">
      {{ rec.run ? `Fase ${PHASE[rec.run.phase]}` : 'Tidak merekam' }}
    </text>
  </svg>
</template>

<style>
.run-gauge {
  display: block;
  width: 100%;
  max-width: 17rem;
  margin: 0 auto;
}

.run-gauge line {
  stroke: var(--accent-vivid);
  stroke-opacity: 0.16;
  stroke-width: 8;
  stroke-linecap: round;
}

.run-gauge line.lit {
  stroke-opacity: 1;
}

.run-gauge-value {
  fill: var(--ink-primary);
  font-size: 40px;
  font-weight: 300;
  letter-spacing: -0.02em;
}

.run-gauge-caption {
  fill: var(--ink-secondary);
  font-size: 13px;
}
</style>

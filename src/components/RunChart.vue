<script setup>
import { computed, ref } from 'vue';
import { PHASES } from '../recorder.js';
import { SENSORS } from '../store.js';

const props = defineProps({ run: Object, sensor: String });

const W = 600;
const H = 100;
const hover = ref(null); // the row under the pointer

const seconds = (at) => (at - props.run.startedAt) / 1000;
const span = computed(() => Math.max(60, seconds(props.run.rows.at(-1)?.at ?? 0)));
const x = (at) => (seconds(at) / span.value) * W;
const volts = (row) => row.values[props.sensor]?.volts;

const last = computed(() => volts(props.run.rows.at(-1) ?? { values: {} }));

/** One path, lifted where a read failed so a gap shows as a gap. At least 50 mV tall. */
const line = computed(() => {
  const known = props.run.rows.map(volts).filter((v) => v !== undefined);
  if (!known.length) return null;
  const lo = Math.min(...known);
  const hi = Math.max(lo + 0.05, ...known);
  let pen = 'M';
  let d = '';
  for (const row of props.run.rows) {
    const v = volts(row);
    if (v === undefined) {
      pen = 'M';
      continue;
    }
    d += `${pen}${x(row.at).toFixed(1)},${(H - ((v - lo) / (hi - lo)) * H).toFixed(1)}`;
    pen = 'L';
  }
  return { d, lo: lo.toFixed(3), hi: hi.toFixed(3) };
});

const marks = computed(() =>
  PHASES.filter((name) => props.run.phaseAt[name]).map((name) => ({
    name,
    x: Math.min(W, x(props.run.phaseAt[name])),
  })),
);

function point(event) {
  const box = event.currentTarget.getBoundingClientRect();
  const at = props.run.startedAt + ((event.clientX - box.left) / box.width) * span.value * 1000;
  hover.value = props.run.rows.reduce(
    (best, row) => (!best || Math.abs(row.at - at) < Math.abs(best.at - at) ? row : best),
    null,
  );
}
</script>

<template>
  <div>
    <div class="d-flex align-items-baseline gap-2">
      <span class="fw-semibold">{{ sensor }}</span>
      <span class="ms-auto font-monospace">{{ last?.toFixed(3) ?? '—' }} V</span>
    </div>
    <svg
      :viewBox="`0 -4 ${W} ${H + 8}`"
      preserveAspectRatio="none"
      class="w-100 d-block run-chart-plot"
      style="height: 140px"
      role="img"
      :aria-label="`Tegangan ${sensor} selama rekaman`"
      @pointermove="point"
      @pointerleave="hover = null"
    >
      <line
        v-for="m in marks"
        :key="m.name"
        :x1="m.x"
        :x2="m.x"
        y1="0"
        :y2="H"
        stroke="var(--bs-border-color)"
        vector-effect="non-scaling-stroke"
      >
        <title>{{ m.name }}</title>
      </line>
      <path
        v-if="line"
        :d="line.d"
        fill="none"
        :stroke="`var(--series-${SENSORS.indexOf(sensor) + 1})`"
        stroke-width="2"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
      <line
        v-if="hover"
        :x1="x(hover.at)"
        :x2="x(hover.at)"
        y1="0"
        :y2="H"
        stroke="var(--bs-secondary-color)"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <div class="d-flex small text-body-secondary font-monospace">
      <template v-if="hover">
        <span>{{ seconds(hover.at).toFixed(1) }} s · {{ hover.phase }}</span>
        <span class="ms-auto">{{ volts(hover)?.toFixed(3) ?? 'gagal' }} V</span>
      </template>
      <template v-else>
        <span v-if="line">{{ line.lo }}–{{ line.hi }} V</span>
        <span class="ms-auto">0–{{ Math.round(span) }} s</span>
      </template>
    </div>
  </div>
</template>

<style>
.run-chart-plot {
  border-radius: var(--border-radius);
  background-color: var(--surface-sunken);
}
</style>

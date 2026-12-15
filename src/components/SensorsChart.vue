<script setup>
import { computed, ref } from 'vue';
import { state, SENSORS } from '../store.js';

const W = 600;
const H = 180;
const PAD = 6; // keeps a 2px line at the top or bottom inside the box

// One y-scale for all five, from 0: they are all volts, so their heights compare.
const chart = computed(() => {
  const all = SENSORS.flatMap((name) => state.sensors[name].history);
  if (all.length < 2) return null;
  const t0 = Math.min(...all.map((p) => p.at));
  const t1 = Math.max(t0 + 1000, ...all.map((p) => p.at));
  const top = Math.max(0.5, ...all.map((p) => p.volts)) * 1.1;
  const x = (at) => ((at - t0) / (t1 - t0)) * W;
  const y = (volts) => PAD + (1 - volts / top) * (H - 2 * PAD);
  const lines = SENSORS.map((name, i) => ({
    name,
    color: `var(--series-${i + 1})`,
    points: state.sensors[name].history.map((p) => `${x(p.at).toFixed(1)},${y(p.volts).toFixed(1)}`).join(' '),
  }));
  return { t0, t1, top, lines, minutes: Math.round((t1 - t0) / 6000) / 10 };
});

const hover = ref(null); // 0..1 across the plot

/** Each sensor's reading nearest the hovered time. */
const readout = computed(() => {
  const c = chart.value;
  if (hover.value == null || !c) return null;
  const at = c.t0 + hover.value * (c.t1 - c.t0);
  const rows = SENSORS.map((name, i) => {
    const history = state.sensors[name].history;
    let best = null;
    for (const p of history) if (!best || Math.abs(p.at - at) < Math.abs(best.at - at)) best = p;
    return { name, color: `var(--series-${i + 1})`, volts: best?.volts };
  });
  return { at, rows };
});

function move(event) {
  const box = event.currentTarget.getBoundingClientRect();
  hover.value = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
}

const clock = (at) => new Date(at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
</script>

<template>
  <div class="sensors-chart">
    <ul class="sensors-legend" aria-label="Sensor">
      <li v-for="(name, i) in SENSORS" :key="name">
        <span class="swatch" :style="{ background: `var(--series-${i + 1})` }"></span>{{ name }}
      </li>
    </ul>

    <div v-if="chart" class="sensors-plot" @pointermove="move" @pointerleave="hover = null">
      <svg
        :viewBox="`0 0 ${W} ${H}`"
        preserveAspectRatio="none"
        role="img"
        :aria-label="`Tegangan lima sensor selama ${chart.minutes} menit terakhir`"
      >
        <line class="grid" x1="0" :y1="H - PAD" :x2="W" :y2="H - PAD" />
        <polyline
          v-for="l in chart.lines"
          :key="l.name"
          :points="l.points"
          :stroke="l.color"
          fill="none"
          stroke-width="2"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-if="readout"
          class="crosshair"
          :x1="hover * W"
          :x2="hover * W"
          y1="0"
          :y2="H"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <div
        v-if="readout"
        class="sensors-tip"
        :style="hover > 0.6 ? { right: `${(1 - hover) * 100}%` } : { left: `${hover * 100}%` }"
      >
        <div class="text-body-secondary mb-1">{{ clock(readout.at) }}</div>
        <div v-for="r in readout.rows" :key="r.name" class="d-flex align-items-center gap-2">
          <span class="swatch" :style="{ background: r.color }"></span>
          <span>{{ r.name }}</span>
          <span class="ms-auto font-monospace">{{ r.volts?.toFixed(3) ?? '—' }} V</span>
        </div>
      </div>
      <div class="d-flex small text-body-secondary font-monospace mt-1">
        <span>{{ clock(chart.t0) }}</span>
        <span class="ms-auto">0–{{ chart.top.toFixed(2) }} V</span>
        <span class="ms-auto">{{ clock(chart.t1) }}</span>
      </div>
    </div>
    <p v-else class="sensors-empty small text-body-secondary mb-0">
      Belum ada bacaan. Hubungkan board untuk melihat tegangan tiap sensor.
    </p>
  </div>
</template>

<style>
.sensors-chart {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  flex: 1;
}

.sensors-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.8125rem;
  color: var(--ink-secondary);
}

.sensors-chart .swatch {
  display: inline-block;
  width: 0.625rem;
  height: 0.625rem;
  margin-right: 0.375rem;
  border-radius: 2px;
  flex-shrink: 0;
}

.sensors-plot {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.sensors-plot svg {
  width: 100%;
  height: 11rem;
  flex: 1;
  cursor: crosshair;
}

.sensors-plot .grid {
  stroke: var(--bs-border-color);
}

.sensors-plot .crosshair {
  stroke: var(--ink-muted);
  stroke-dasharray: 3 3;
}

.sensors-tip {
  position: absolute;
  top: 0;
  min-width: 10rem;
  margin: 0 0.5rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--border-radius);
  background-color: var(--surface-panel);
  box-shadow: var(--box-shadow-lg);
  font-size: 0.75rem;
  pointer-events: none;
}

.sensors-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 11rem;
  border: 1px dashed var(--bs-border-color);
  border-radius: var(--border-radius);
  text-align: center;
  padding: 1rem;
}
</style>

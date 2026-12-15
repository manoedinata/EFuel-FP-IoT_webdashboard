<script setup>
import { computed } from 'vue';

const props = defineProps({ name: String, history: Array, color: { type: String, default: 'var(--accent-vivid)' } });

const W = 300;
const H = 80;

/** The history as an SVG polyline, scaled to its own range (at least 50 mV tall). */
const c = computed(() => {
  const { history } = props;
  if (history.length < 2) return null;
  const volts = history.map((p) => p.volts);
  const lo = Math.min(...volts);
  const hi = Math.max(lo + 0.05, Math.max(...volts));
  const t0 = history[0].at;
  const span = Math.max(1, history.at(-1).at - t0);
  const points = history
    .map((p) => `${(((p.at - t0) / span) * W).toFixed(1)},${(H - ((p.volts - lo) / (hi - lo)) * H).toFixed(1)}`)
    .join(' ');
  return { points, lo: lo.toFixed(3), hi: hi.toFixed(3), minutes: Math.round(span / 6000) / 10 };
});
</script>

<template>
  <div v-if="c" class="sensor-chart mt-2">
    <svg
      :viewBox="`0 0 ${W} ${H}`"
      preserveAspectRatio="none"
      class="w-100 sensor-chart-plot"
      role="img"
      :aria-label="`Tegangan ${name} selama ${c.minutes} menit terakhir`"
    >
      <polyline
        :points="c.points"
        fill="none"
        stroke-linejoin="round"
        :stroke="color"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <div class="d-flex flex-wrap small text-body-secondary font-monospace">
      <span>{{ c.lo }}–{{ c.hi }} V</span>
      <span class="ms-auto">{{ c.minutes }} menit terakhir</span>
    </div>
  </div>
</template>

<style>
.sensor-chart svg {
  height: 120px;
}

.sensor-chart-plot {
  border-radius: var(--border-radius);
  background-color: var(--surface-sunken);
}

/* On a one-screen page (see layout/_main.scss) the charts take the height that is left. */
@media (min-width: 992px) and (min-height: 600px) {
  .one-screen .sensor-chart {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 60px;
  }

  .one-screen .sensor-chart svg {
    flex: 1;
    height: 0;
    min-height: 0;
  }
}
</style>

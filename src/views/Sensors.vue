<script setup>
import { computed, onUnmounted } from 'vue';
import { state, SENSORS, watchSensors } from '../store.js';

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

const NAMES = {
  MQ2: 'MQ-2 · combustible gas, smoke',
  MQ3: 'MQ-3 · alcohol',
  MQ5: 'MQ-5 · LPG, natural gas',
  MQ6: 'MQ-6 · LPG, butane',
  MQ135: 'MQ-135 · air quality',
};
const W = 300;
const H = 80;

// Read only while this page is open: each read shares the line with the WiFi poll.
onUnmounted(watchSensors());

/** The history as an SVG polyline, scaled to its own range (at least 50 mV tall). */
function chart(history) {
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
}
</script>

<template>
  <div class="sensor-page">
    <div v-for="name in SENSORS" :key="name" class="sensor">
      <div class="card h-100">
        <div class="card-header d-flex align-items-center gap-2 py-2">
          <span class="fw-semibold text-truncate">{{ NAMES[name] }}</span>
          <span class="text-body-secondary small font-monospace ms-auto">{{ name }}</span>
        </div>
        <div class="card-body d-flex flex-column py-2">
          <p v-if="offline" class="text-body-secondary small mb-0">Connect the board to read.</p>
          <template v-else>
            <div class="d-flex align-items-baseline gap-3">
              <span class="h3 mb-0 font-monospace">
                {{ state.sensors[name].volts?.toFixed(3) ?? '—' }}
              </span>
              <span class="text-body-secondary">V</span>
              <span class="ms-auto small text-body-secondary font-monospace">
                raw {{ state.sensors[name].raw ?? '—' }}
              </span>
            </div>
            <div
              v-if="state.sensors[name].error"
              class="alert alert-warning py-2 mt-2 mb-0 small"
            >
              {{ state.sensors[name].error }}.
              <template v-if="state.sensors[name].error.includes('does not know')">
                Update its firmware.
              </template>
              <template v-else>
                The ADC runs from the 5 V on J1; check that it is connected.
              </template>
            </div>
            <template v-for="c in [chart(state.sensors[name].history)]" :key="name">
              <div v-if="c" class="sensor-chart mt-2">
                <svg
                  :viewBox="`0 0 ${W} ${H}`"
                  preserveAspectRatio="none"
                  class="w-100 border rounded"
                  role="img"
                  :aria-label="`${name} voltage over the last ${c.minutes} minutes`"
                >
                  <polyline
                    :points="c.points"
                    fill="none"
                    stroke="var(--bs-primary)"
                    stroke-width="1.5"
                    vector-effect="non-scaling-stroke"
                  />
                </svg>
                <div class="d-flex small text-body-secondary font-monospace">
                  <span>{{ c.lo }}–{{ c.hi }} V</span>
                  <span class="ms-auto">last {{ c.minutes }} min</span>
                </div>
              </div>
            </template>
          </template>
        </div>
      </div>
    </div>
    <div>
      <p class="form-text mb-0">
        Read once a second while this page is open. A higher voltage means more gas; the sensors
        are not calibrated, so there is no ppm. Let the heaters run several minutes before trusting
        a reading. Reads in the second after the pump switches are skipped, because the relay sags
        the 5 V rail.
      </p>
    </div>
  </div>
</template>

<style>
.sensor-page {
  display: grid;
  gap: 1rem;
}

.sensor {
  min-width: 0;
  min-height: 0;
}

.sensor-chart svg {
  height: 120px;
}

/* On a desktop every chart shares one screen: the page is as tall as the window and the
   charts take what is left. Anything smaller scrolls as usual. */
@media (min-width: 992px) and (min-height: 600px) {
  .admin-wrapper:has(.sensor-page) {
    display: flex;
    flex-direction: column;
    height: 100dvh;
  }

  .admin-wrapper:has(.sensor-page) .admin-main {
    flex: 1;
    min-height: 0;
  }

  .admin-main > :has(> .sensor-page) {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding-block: 1rem !important; /* over the p-4 utility */
  }

  .admin-main > :has(> .sensor-page) > :first-child {
    margin-bottom: 0.75rem !important; /* over mb-4 */
  }

  .sensor-page {
    flex: 1;
    min-height: 0;
    grid-template: repeat(2, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr));
  }

  .sensor .card-body {
    min-height: 0;
    overflow-y: auto;
  }

  .sensor-chart {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 60px;
  }

  .sensor-chart svg {
    flex: 1;
    height: 0;
    min-height: 0;
  }
}
</style>

<script setup>
import { computed, onUnmounted } from 'vue';
import { state, SENSORS, watchSensors } from '../store.js';
import SensorChart from '../components/SensorChart.vue';

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

const NAMES = {
  MQ2: 'MQ-2 · combustible gas, smoke',
  MQ3: 'MQ-3 · alcohol',
  MQ5: 'MQ-5 · LPG, natural gas',
  MQ6: 'MQ-6 · LPG, butane',
  MQ135: 'MQ-135 · air quality',
};

// Read only while this page is open: each read shares the line with the WiFi poll.
onUnmounted(watchSensors());
</script>

<template>
  <div class="sensor-page one-screen">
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
            <SensorChart :name="name" :history="state.sensors[name].history" />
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

@media (min-width: 992px) and (min-height: 600px) {
  .sensor-page {
    grid-template: repeat(2, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr));
  }

  .sensor .card-body {
    min-height: 0;
    overflow-y: auto;
  }
}
</style>

<script setup>
import { computed, onUnmounted } from 'vue';
import { state, SENSORS, watchSensors } from '../store.js';
import SensorChart from '../components/SensorChart.vue';

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

const NAMES = {
  MQ2: 'MQ-2 · gas mudah terbakar, asap',
  MQ3: 'MQ-3 · alkohol',
  MQ5: 'MQ-5 · LPG, gas alam',
  MQ6: 'MQ-6 · LPG, butana',
  MQ135: 'MQ-135 · kualitas udara',
};

// Read only while this page is open: each read shares the line with the WiFi poll.
onUnmounted(watchSensors());
</script>

<template>
  <div class="sensor-page one-screen">
    <div v-for="(name, i) in SENSORS" :key="name" class="sensor">
      <div class="card h-100">
        <div class="card-body d-flex flex-column p-3">
          <div class="card-head">
            <h2 class="d-flex align-items-center text-truncate">
              <span class="sensor-swatch" :style="{ background: `var(--series-${i + 1})` }"></span>{{ name }}
            </h2>
            <span class="small text-body-secondary text-truncate">{{ NAMES[name].split(' · ')[1] }}</span>
          </div>
          <p v-if="offline" class="text-body-secondary small mb-0">Hubungkan board untuk membaca.</p>
          <template v-else>
            <p class="metric mb-1">{{ state.sensors[name].volts?.toFixed(3) ?? '—' }}<small>V</small></p>
            <div class="metric-foot">
              <span>{{ NAMES[name].split(' · ')[0] }}</span>
              <span class="font-monospace">mentah {{ state.sensors[name].raw ?? '—' }}</span>
            </div>
            <div
              v-if="state.sensors[name].error"
              class="alert alert-warning py-2 mt-2 mb-0"
            >
              {{ state.sensors[name].error }}.
              <template v-if="state.sensors[name].error.includes('tidak mengenali')">
                Perbarui firmware-nya.
              </template>
              <template v-else-if="state.sensors[name].error.includes('gagal membaca')">
                ADC memakai 5 V dari J1; pastikan tersambung.
              </template>
            </div>
            <SensorChart :name="name" :history="state.sensors[name].history" :color="`var(--series-${i + 1})`" />
          </template>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="card-body p-3">
        <div class="card-head">
          <h2><i class="bi bi-info-circle me-2"></i>Cara membaca</h2>
        </div>
        <p class="small text-body-secondary mb-0">
          Dibaca tiap detik selama halaman ini terbuka. Tegangan lebih tinggi berarti gas lebih
          banyak; sensor belum dikalibrasi, jadi tidak ada ppm. Biarkan pemanas menyala beberapa
          menit sebelum mempercayai hasilnya. Pembacaan dilewati selama satu detik setelah pompa
          berganti, karena relay menurunkan tegangan 5 V sesaat.
        </p>
      </div>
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

.sensor-swatch {
  flex-shrink: 0;
  width: 0.625rem;
  height: 0.625rem;
  margin-right: 0.5rem;
  border-radius: 2px;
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

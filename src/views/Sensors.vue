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
    <div v-for="name in SENSORS" :key="name" class="sensor">
      <div class="card h-100">
        <div class="card-header d-flex align-items-center gap-2 py-2">
          <span class="fw-semibold text-truncate">{{ NAMES[name] }}</span>
          <span class="text-body-secondary small font-monospace ms-auto">{{ name }}</span>
        </div>
        <div class="card-body d-flex flex-column py-2">
          <p v-if="offline" class="text-body-secondary small mb-0">Hubungkan board untuk membaca.</p>
          <template v-else>
            <div class="d-flex align-items-baseline gap-3">
              <span class="h3 mb-0 font-monospace">
                {{ state.sensors[name].volts?.toFixed(3) ?? '—' }}
              </span>
              <span class="text-body-secondary">V</span>
              <span class="ms-auto small text-body-secondary font-monospace">
                mentah {{ state.sensors[name].raw ?? '—' }}
              </span>
            </div>
            <div
              v-if="state.sensors[name].error"
              class="alert alert-warning py-2 mt-2 mb-0 small"
            >
              {{ state.sensors[name].error }}.
              <template v-if="state.sensors[name].error.includes('tidak mengenali')">
                Perbarui firmware-nya.
              </template>
              <template v-else-if="state.sensors[name].error.includes('gagal membaca')">
                ADC memakai 5 V dari J1; pastikan tersambung.
              </template>
            </div>
            <SensorChart :name="name" :history="state.sensors[name].history" />
          </template>
        </div>
      </div>
    </div>
    <div>
      <p class="form-text mb-0">
        Dibaca tiap detik selama halaman ini terbuka. Tegangan lebih tinggi berarti gas lebih
        banyak; sensor belum dikalibrasi, jadi tidak ada ppm. Biarkan pemanas menyala beberapa
        menit sebelum mempercayai hasilnya. Pembacaan dilewati selama satu detik setelah pompa
        berganti, karena relay menurunkan tegangan 5 V sesaat.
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

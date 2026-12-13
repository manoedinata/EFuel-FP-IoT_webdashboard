<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { RouterLink } from 'vue-router';
import { state, SENSORS, watchSensors } from '../store.js';
import { rec, loadRuns } from '../recorder.js';
import { LINK, WIFI, PUMP, PHASE, uptime } from '../labels.js';
import SensorChart from '../components/SensorChart.vue';

const link = computed(() => LINK[state.link]);
const pump = computed(() => PUMP[state.pump] ?? PUMP.UNKNOWN);
const wifi = computed(() => WIFI[state.wifi.status] ?? WIFI.UNKNOWN);
const last = computed(() => rec.runs[0]);
const elapsed = computed(() =>
  Math.max(0, Math.floor((rec.now - rec.run.phaseAt[rec.run.phase]) / 1000)),
);

onMounted(loadRuns);
onUnmounted(watchSensors());
</script>

<template>
  <div class="dash one-screen">
    <div class="dash-tiles">
      <div v-for="name in SENSORS" :key="name" class="card">
        <div class="card-body d-flex flex-column p-3">
          <div class="d-flex align-items-baseline">
            <RouterLink to="/sensors" class="stretched-link fw-semibold link-body-emphasis text-decoration-none">
              {{ name }}
            </RouterLink>
            <span class="h4 mb-0 ms-auto font-monospace">
              {{ state.sensors[name].volts?.toFixed(3) ?? '—' }}
            </span>
            <span class="ms-1 text-body-secondary">V</span>
          </div>
          <div v-if="state.sensors[name].error" class="small text-warning-emphasis mt-1">
            <i class="bi bi-exclamation-triangle me-1"></i>{{ state.sensors[name].error }}
          </div>
          <SensorChart :name="name" :history="state.sensors[name].history" />
        </div>
      </div>
    </div>

    <div class="dash-cards">
      <div class="card">
        <div class="card-body p-3">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <RouterLink to="/serial" class="stretched-link fw-semibold link-body-emphasis text-decoration-none">
              Board
            </RouterLink>
            <span class="badge ms-auto" :class="link.css">{{ link.label }}</span>
          </div>
          <p v-if="state.link === 'offline'" class="small mb-0">
            <template v-if="state.supported">
              Tekan Hubungkan di kanan atas, lalu pilih USB atau MQTT. Untuk USB, pilih “USB JTAG/serial
              debug unit”.
            </template>
            <template v-else>Tekan Hubungkan di kanan atas, lalu pilih MQTT. Untuk USB, buka di Chrome atau Edge.</template>
          </p>
          <p v-else-if="state.via === 'mqtt'" class="small text-body-secondary mb-0">Lewat MQTT</p>
          <p v-else class="small mb-0">
            <span class="text-body-secondary">Aktif</span>
            <span class="font-monospace ms-2">{{ uptime(state.uptimeMs) || '—' }}</span>
          </p>
        </div>
      </div>

      <div class="card">
        <div class="card-body p-3">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <RouterLink to="/pump" class="stretched-link fw-semibold link-body-emphasis text-decoration-none">
              Pompa
            </RouterLink>
            <span class="badge ms-auto" :class="pump.css">{{ pump.label }}</span>
          </div>
          <p class="small text-body-secondary mb-0">Perintah terakhir, bukan hasil pengukuran.</p>
        </div>
      </div>

      <div class="card">
        <div class="card-body p-3">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <RouterLink to="/wifi" class="stretched-link fw-semibold link-body-emphasis text-decoration-none">
              WiFi
            </RouterLink>
            <span class="badge ms-auto" :class="wifi.css">{{ wifi.label }}</span>
          </div>
          <p class="small mb-0">
            <span class="text-body-secondary">IP</span>
            <span class="font-monospace ms-2">{{ state.wifi.ip || '—' }}</span>
          </p>
        </div>
      </div>

      <div class="card">
        <div class="card-body p-3">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <RouterLink to="/acquisition" class="stretched-link fw-semibold link-body-emphasis text-decoration-none">
              Akuisisi data
            </RouterLink>
            <span v-if="rec.run" class="badge ms-auto text-bg-danger">Merekam</span>
          </div>
          <p v-if="rec.error" class="small text-danger-emphasis mb-1">{{ rec.error }}</p>
          <p v-if="rec.run" class="small text-break mb-0">
            {{ rec.run.label }} · {{ PHASE[rec.run.phase] }}
            <span class="font-monospace">{{ elapsed }} / {{ rec.run.seconds[rec.run.phase] }} s</span>
          </p>
          <p v-else-if="last" class="small text-break mb-0">
            Terakhir: {{ last.label }} <span class="font-monospace">{{ last.id }}</span>
            ({{ last.status }}).
            <span class="text-body-secondary">{{ rec.runs.length }} rekaman tersimpan.</span>
          </p>
          <p v-else class="small text-body-secondary mb-0">Belum ada rekaman tersimpan.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.dash,
.dash-tiles,
.dash-cards {
  display: grid;
  gap: 1rem;
}

.dash-tiles {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
}

.dash-cards {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); /* one column on phones */
}

@media (min-width: 992px) and (min-height: 600px) {
  .dash {
    grid-template-rows: minmax(0, 1fr) auto;
  }

  .dash-tiles {
    min-height: 0;
    grid-auto-rows: minmax(0, 1fr);
  }

  .dash-tiles .card,
  .dash-tiles .card-body {
    min-height: 0;
  }

  .dash-tiles .card-body {
    overflow-y: auto;
  }
}
</style>

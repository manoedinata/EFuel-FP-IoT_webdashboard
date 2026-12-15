<script setup>
import { computed, onMounted, onUnmounted, watch } from 'vue';
import { state, form, startScan, stopScan, rescan } from '../store.js';

const offline = computed(
  () => ['offline', 'opening'].includes(state.link) || state.via === 'mqtt', // it scans over USB only
);

const STATUS = {
  RESULT: '',
  SCANNING: 'Memindai…',
  OFF: 'Tidak memindai.',
  FAILED: 'Pemindaian terakhir tidak menemukan jaringan.',
};

const age = computed(() => {
  const ms = state.scan.ageMs;
  return ms === null ? '' : `${Math.round(ms / 1000)} detik lalu`;
});

/** Four bars over the usable range: -50 dBm and up is full, -90 and below is one. */
function bars(rssi) {
  return Math.min(4, Math.max(1, Math.round((rssi + 100) / 12)));
}

function pick(network) {
  form.ssid = network.ssid;
  form.auth = network.auth;
}

onMounted(startScan);
// Each sweep briefly drops the station, so scanning stops with this card.
onUnmounted(stopScan);
watch(
  () => state.link,
  (link) => {
    if (link === 'online') startScan();
  },
);
</script>

<template>
  <div class="card">
    <div class="card-body p-3">
      <div class="card-head">
        <h2>
          Jaringan
          <span class="small text-body-secondary fw-normal ms-2">{{ age || STATUS[state.scan.status] }}</span>
        </h2>
        <button
          class="card-go border-0"
          type="button"
          title="Pindai ulang"
          aria-label="Pindai ulang"
          :disabled="offline"
          @click="rescan"
        >
          <i class="bi bi-arrow-clockwise"></i>
        </button>
      </div>

      <ul v-if="state.wifi.status === 'CONNECTED' && !offline" class="notices mb-2">
        <li class="notice tone-warning">
          <span>
            Tiap pemindaian meninggalkan jaringan sebentar, jadi koneksi board terputus selama
            daftar ini terbuka.
          </span>
        </li>
      </ul>

      <ul class="facts scan-list">
        <li v-if="offline" class="text-body-secondary small">
          {{ state.via === 'mqtt' ? 'Pemindaian hanya bisa lewat USB.' : 'Hubungkan board untuk memindai.' }}
        </li>
        <li v-else-if="!state.scan.networks.length" class="text-body-secondary small">
          {{ state.scan.status === 'SCANNING' ? 'Memindai…' : 'Belum ada jaringan.' }}
        </li>
        <li v-for="net in state.scan.networks" :key="net.ssid">
          <button
            type="button"
            class="scan-pick"
            :aria-pressed="net.ssid === form.ssid"
            @click="pick(net)"
          >
            <span class="fact-icon">
              <i class="bi" :class="`bi-reception-${bars(net.rssi)}`" aria-hidden="true"></i>
            </span>
            <span class="text-truncate">{{ net.ssid }}</span>
            <i v-if="net.auth !== 'OPEN'" class="bi bi-lock text-body-secondary" title="Perlu kata sandi"></i>
            <span class="ms-auto font-monospace small text-body-secondary">{{ net.rssi }} dBm</span>
          </button>
        </li>
      </ul>

      <p class="form-text mt-2 mb-0">
        Jaringan tersembunyi tidak muncul di sini: ketik SSID-nya di formulir WiFi.
      </p>
    </div>
  </div>
</template>

<style>
.scan-list > li {
  padding: 0;
}

.scan-list > li.small {
  padding: 0.5rem 0;
}

.scan-pick {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem;
  border: 0;
  border-radius: var(--border-radius);
  background: none;
  color: var(--ink-primary);
  text-align: start;
}

.scan-pick:hover,
.scan-pick[aria-pressed='true'] {
  background-color: var(--surface-sunken);
}

.scan-pick[aria-pressed='true'] .fact-icon {
  color: #fff;
  background-color: var(--accent-vivid);
}
</style>

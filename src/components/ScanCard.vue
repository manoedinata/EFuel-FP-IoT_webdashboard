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
    <div class="card-header d-flex flex-wrap align-items-center gap-2">
      <span class="fw-semibold">Jaringan</span>
      <span v-if="age" class="text-body-secondary small">{{ age }}</span>
      <span v-else class="text-body-secondary small">{{ STATUS[state.scan.status] }}</span>
      <button class="btn btn-sm btn-outline-secondary ms-auto" :disabled="offline" @click="rescan">
        <i class="bi bi-arrow-clockwise me-1"></i>Pindai ulang
      </button>
    </div>

    <div v-if="state.wifi.status === 'CONNECTED' && !offline" class="alert alert-warning rounded-0 mb-0 small">
      Tiap pemindaian meninggalkan jaringan sebentar, jadi koneksi board terputus selama daftar
      ini terbuka.
    </div>

    <ul class="list-group list-group-flush">
      <li v-if="offline" class="list-group-item text-body-secondary small">
        {{ state.via === 'mqtt' ? 'Pemindaian hanya bisa lewat USB.' : 'Hubungkan board untuk memindai.' }}
      </li>
      <li
        v-else-if="!state.scan.networks.length"
        class="list-group-item text-body-secondary small"
      >
        {{ state.scan.status === 'SCANNING' ? 'Memindai…' : 'Belum ada jaringan.' }}
      </li>
      <li v-for="net in state.scan.networks" :key="net.ssid" class="list-group-item p-0">
        <button
          class="btn btn-link w-100 text-start text-decoration-none text-body d-flex align-items-center gap-2 px-3 py-2"
          :class="{ 'bg-body-secondary': net.ssid === form.ssid }"
          @click="pick(net)"
        >
          <i class="bi" :class="`bi-reception-${bars(net.rssi)}`" aria-hidden="true"></i>
          <span class="text-truncate">{{ net.ssid }}</span>
          <i v-if="net.auth !== 'OPEN'" class="bi bi-lock text-body-secondary" title="Perlu kata sandi"></i>
          <span class="ms-auto font-monospace small text-body-secondary">{{ net.rssi }} dBm</span>
        </button>
      </li>
    </ul>

    <div class="card-footer small text-body-secondary">
      Jaringan tersembunyi tidak muncul di sini: ketik SSID-nya di formulir WiFi.
    </div>
  </div>
</template>

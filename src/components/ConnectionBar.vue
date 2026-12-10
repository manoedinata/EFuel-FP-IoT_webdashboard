<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import 'bootstrap/js/dist/dropdown';
import { state, brokerReady, connect, connectMqtt, disconnect } from '../store.js';
import { LINK, uptime as format } from '../labels.js';

const badge = computed(() => LINK[state.link]);

const uptime = computed(() => format(state.uptimeMs));

const router = useRouter();

function mqtt() {
  if (brokerReady()) return connectMqtt();
  state.error = 'Pengaturan MQTT belum lengkap. Isi dan simpan dulu.';
  router.push('/mqtt');
}
</script>

<template>
  <span v-if="state.device" class="small text-body-secondary d-none d-lg-inline">{{
    state.device
  }}</span>
  <span v-if="uptime" class="font-monospace text-body-secondary small d-none d-md-inline"
    >aktif {{ uptime }}</span
  >
  <span class="badge" :class="badge.css">{{ badge.label }}</span>
  <div v-if="state.link === 'offline'" class="position-relative">
    <button
      class="btn btn-primary btn-sm dropdown-toggle"
      type="button"
      data-bs-toggle="dropdown"
      aria-expanded="false"
    >
      <i class="bi bi-power me-1"></i>Hubungkan
    </button>
    <ul class="dropdown-menu dropdown-menu-end position-absolute">
      <li>
        <button class="dropdown-item" type="button" :disabled="!state.supported" @click="connect()">
          USB
        </button>
      </li>
      <li><button class="dropdown-item" type="button" @click="mqtt">MQTT</button></li>
    </ul>
  </div>
  <button v-else class="btn btn-outline-secondary btn-sm" @click="disconnect">
    <i class="bi bi-power me-1"></i>Putuskan
  </button>
</template>

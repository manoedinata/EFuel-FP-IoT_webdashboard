<script setup>
import { computed } from 'vue';
import { state, connect, disconnect } from '../store.js';

const BADGES = {
  offline: { text: 'Disconnected', css: 'text-bg-secondary' },
  opening: { text: 'Opening…', css: 'text-bg-warning' },
  online: { text: 'Live', css: 'text-bg-success' },
  stale: { text: 'No heartbeat', css: 'text-bg-danger' },
};

const badge = computed(() => BADGES[state.link]);

const uptime = computed(() => {
  if (state.uptimeMs === null) return '';
  const total = Math.floor(state.uptimeMs / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
});
</script>

<template>
  <span v-if="state.device" class="small text-body-secondary d-none d-lg-inline">{{
    state.device
  }}</span>
  <span v-if="uptime" class="font-monospace text-body-secondary small d-none d-md-inline"
    >up {{ uptime }}</span
  >
  <span class="badge" :class="badge.css">{{ badge.text }}</span>
  <button
    v-if="state.link === 'offline'"
    class="btn btn-primary btn-sm"
    :disabled="!state.supported"
    @click="connect"
  >
    <i class="bi bi-power me-1"></i>Connect
  </button>
  <button v-else class="btn btn-outline-secondary btn-sm" @click="disconnect">
    <i class="bi bi-power me-1"></i>Disconnect
  </button>
</template>

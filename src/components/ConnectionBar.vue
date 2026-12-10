<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { state, connect, disconnect } from '../store.js';
import { LINK, uptime as format } from '../labels.js';

const badge = computed(() => LINK[state.link]);

const uptime = computed(() => format(state.uptimeMs));
</script>

<template>
  <span v-if="state.device" class="small text-body-secondary d-none d-lg-inline">{{
    state.device
  }}</span>
  <span v-if="uptime" class="font-monospace text-body-secondary small d-none d-md-inline"
    >aktif {{ uptime }}</span
  >
  <span class="badge" :class="badge.css">{{ badge.label }}</span>
  <RouterLink
    v-if="state.link === 'offline'"
    to="/mqtt"
    class="btn btn-outline-secondary btn-sm"
  >
    MQTT
  </RouterLink>
  <button
    v-if="state.link === 'offline'"
    class="btn btn-primary btn-sm"
    :disabled="!state.supported"
    @click="connect()"
  >
    <i class="bi bi-power me-1"></i>USB
  </button>
  <button v-else class="btn btn-outline-secondary btn-sm" @click="disconnect">
    <i class="bi bi-power me-1"></i>Putuskan
  </button>
</template>

<script setup>
import { computed } from 'vue';
import 'bootstrap/js/dist/dropdown';
import { state, connect, connectMqtt, disconnect } from '../store.js';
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
  <div v-if="state.link === 'offline'" class="position-relative">
    <button
      class="btn btn-primary btn-sm dropdown-toggle"
      type="button"
      data-bs-toggle="dropdown"
      aria-expanded="false"
      aria-label="Hubungkan"
    >
      <i class="bi bi-power"></i><span class="d-none d-sm-inline ms-1">Hubungkan</span>
    </button>
    <ul class="dropdown-menu dropdown-menu-end position-absolute">
      <li>
        <button class="dropdown-item" type="button" :disabled="!state.supported" @click="connect()">
          USB
        </button>
      </li>
      <li><button class="dropdown-item" type="button" @click="connectMqtt">MQTT</button></li>
    </ul>
  </div>
  <button v-else class="btn btn-outline-secondary btn-sm" aria-label="Putuskan" @click="disconnect">
    <i class="bi bi-power"></i><span class="d-none d-sm-inline ms-1">Putuskan</span>
  </button>
</template>

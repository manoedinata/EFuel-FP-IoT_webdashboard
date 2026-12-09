<script setup>
import { computed } from 'vue';
import { state, setPump, refreshPump } from '../store.js';

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

const STATUS = {
  ON: { label: 'On', css: 'text-bg-success' },
  OFF: { label: 'Off', css: 'text-bg-secondary' },
};
const status = computed(() => STATUS[state.pump] ?? { label: 'Unknown', css: 'text-bg-secondary' });
</script>

<template>
  <div class="row g-4">
    <div class="col-12 col-xl-6">
      <div class="card">
        <div class="card-header d-flex align-items-center gap-2">
          <span class="fw-semibold">Pump</span>
          <span class="badge" :class="status.css">{{ status.label }}</span>
          <button
            class="btn btn-sm btn-outline-secondary ms-auto"
            :disabled="offline"
            @click="refreshPump"
          >
            Refresh
          </button>
        </div>
        <div class="card-body">
          <div class="btn-group" role="group" aria-label="Pump">
            <button
              type="button"
              class="btn"
              :class="state.pump === 'OFF' ? 'btn-secondary' : 'btn-outline-secondary'"
              :disabled="offline"
              @click="setPump(false)"
            >
              <i class="bi bi-stop-fill me-1"></i>Off
            </button>
            <button
              type="button"
              class="btn"
              :class="state.pump === 'ON' ? 'btn-success' : 'btn-outline-success'"
              :disabled="offline"
              @click="setPump(true)"
            >
              <i class="bi bi-play-fill me-1"></i>On
            </button>
          </div>
          <p class="form-text mb-0 mt-3">
            This is what the board last told the relay, not a measurement: with no 5 V on J1 the
            relay does not move, and the board cannot tell. The pump is off after every reboot.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

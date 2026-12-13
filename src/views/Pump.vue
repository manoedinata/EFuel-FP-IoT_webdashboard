<script setup>
import { computed } from 'vue';
import { state, setPump, refreshPump } from '../store.js';
import { PUMP } from '../labels.js';

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

const status = computed(() => PUMP[state.pump] ?? PUMP.UNKNOWN);
</script>

<template>
  <div class="row g-4">
    <div class="col-12 col-xl-6">
      <div class="card">
        <div class="card-header d-flex flex-wrap align-items-center gap-2">
          <span class="fw-semibold">Pompa</span>
          <span class="badge" :class="status.css">{{ status.label }}</span>
          <button
            class="btn btn-sm btn-outline-secondary ms-auto"
            :disabled="offline"
            @click="refreshPump"
          >
            Segarkan
          </button>
        </div>
        <div class="card-body">
          <div class="btn-group" role="group" aria-label="Pompa">
            <button
              type="button"
              class="btn"
              :class="state.pump === 'OFF' ? 'btn-secondary' : 'btn-outline-secondary'"
              :disabled="offline"
              @click="setPump(false)"
            >
              <i class="bi bi-stop-fill me-1"></i>Matikan
            </button>
            <button
              type="button"
              class="btn"
              :class="state.pump === 'ON' ? 'btn-success' : 'btn-outline-success'"
              :disabled="offline"
              @click="setPump(true)"
            >
              <i class="bi bi-play-fill me-1"></i>Nyalakan
            </button>
          </div>
          <p class="form-text mb-0 mt-3">
            Ini perintah terakhir board ke relay, bukan hasil pengukuran: tanpa 5 V di J1 relay
            tidak bergerak, dan board tidak mengetahuinya. Pompa selalu mati setelah board menyala
            ulang.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

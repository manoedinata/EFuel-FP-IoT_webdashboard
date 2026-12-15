<script setup>
import { computed } from 'vue';
import { state, setPump, refreshPump } from '../store.js';
import { PUMP } from '../labels.js';
import RigDiagram from '../components/RigDiagram.vue';

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

const status = computed(() => PUMP[state.pump] ?? PUMP.UNKNOWN);
</script>

<template>
  <div class="page-split">
    <section class="page-split-hero" aria-label="Alat">
      <RigDiagram />
    </section>

    <div class="card">
      <div class="card-body p-3">
        <div class="card-head">
          <h2>Pompa</h2>
          <button
            class="card-go border-0"
            type="button"
            title="Segarkan"
            aria-label="Segarkan status pompa"
            :disabled="offline"
            @click="refreshPump"
          >
            <i class="bi bi-arrow-clockwise"></i>
          </button>
        </div>

        <p class="metric">
          <span class="status-dot align-middle" :class="status.css.replace('text-bg-', 'bg-')"></span>{{ status.label }}
        </p>

        <div class="segmented" role="group" aria-label="Pompa">
          <button type="button" :aria-pressed="state.pump === 'OFF'" :disabled="offline" @click="setPump(false)">
            <i class="bi bi-stop-fill me-1"></i>Matikan
          </button>
          <button type="button" :aria-pressed="state.pump === 'ON'" :disabled="offline" @click="setPump(true)">
            <i class="bi bi-play-fill me-1"></i>Nyalakan
          </button>
        </div>

        <ul class="notices mt-3">
          <li class="notice tone-info">
            <span>
              Ini perintah terakhir board ke relay, bukan hasil pengukuran: tanpa 5 V di J1 relay
              tidak bergerak, dan board tidak mengetahuinya. Pompa selalu mati setelah board
              menyala ulang.
            </span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

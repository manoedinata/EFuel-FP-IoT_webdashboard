<script setup>
import { computed, ref } from 'vue';
import { state, form, connectWifi, disconnectWifi, refreshWifi, setTxPower } from '../store.js';
import { WIFI } from '../labels.js';

const password = ref('');

const status = computed(() => WIFI[state.wifi.status] ?? WIFI.UNKNOWN);
const offline = computed(() => state.link === 'offline' || state.link === 'opening');
// The board takes WiFi changes over USB only.
const locked = computed(() => offline.value || state.via === 'mqtt');
const connecting = computed(() => state.wifi.status === 'CONNECTING');
// An open network takes no password at all, which is not the same as an empty one.
const open = computed(() => form.auth === 'OPEN');
// Nothing to drop when the board has no network and is not trying to reach one.
const linked = computed(() => !['OFF', 'NO_SAVED', 'UNKNOWN'].includes(state.wifi.status));

function submit() {
  connectWifi(form.ssid, open.value ? '' : password.value);
  password.value = ''; // the board keeps it in its own flash; this page keeps nothing
}
</script>

<template>
  <div class="card">
    <div class="card-body p-3">
      <div class="card-head">
        <h2>WiFi</h2>
        <button
          class="card-go border-0"
          type="button"
          title="Segarkan"
          aria-label="Segarkan status WiFi"
          :disabled="offline"
          @click="refreshWifi"
        >
          <i class="bi bi-arrow-clockwise"></i>
        </button>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <p class="metric mb-0">
          <span class="status-dot align-middle" :class="status.css.replace('text-bg-', 'bg-')"></span>{{ status.label }}
        </p>
        <button
          class="btn btn-sm btn-outline-danger ms-auto"
          :disabled="locked || !linked"
          @click="disconnectWifi"
        >
          Putuskan
        </button>
      </div>

      <div v-if="state.via === 'mqtt'" class="alert alert-info py-2 mt-3 mb-0">
        Lewat MQTT, WiFi hanya bisa dilihat. Hubungkan board dengan USB untuk mengubahnya.
      </div>

      <ul class="facts mt-3">
        <li>
          <span class="fact-icon"><i class="bi bi-geo-alt"></i></span>
          <span class="text-body-secondary">IP</span>
          <span class="ms-auto font-monospace">{{ state.wifi.ip || '—' }}</span>
        </li>
        <li>
          <span class="fact-icon"><i class="bi bi-hdd"></i></span>
          <span class="text-body-secondary">MAC</span>
          <span class="ms-auto font-monospace">{{ state.wifi.mac || '—' }}</span>
        </li>
        <li v-if="state.wifi.reason">
          <span class="fact-icon"><i class="bi bi-info-circle"></i></span>
          <span class="text-body-secondary">Alasan</span>
          <span class="ms-auto font-monospace text-end text-break">{{ state.wifi.reason }}</span>
        </li>
        <li>
          <span class="fact-icon"><i class="bi bi-wifi"></i></span>
          <span class="text-body-secondary">Jangkauan</span>
          <span v-if="state.tx.dbm" class="font-monospace text-body-secondary small ms-auto">{{ state.tx.dbm }} dBm</span>
          <span class="segmented" :class="{ 'ms-auto': !state.tx.dbm }" role="group" aria-label="Daya pancar">
            <button type="button" :aria-pressed="state.tx.level === 'LOW'" :disabled="locked" @click="setTxPower('LOW')">
              Normal
            </button>
            <button type="button" :aria-pressed="state.tx.level === 'MAX'" :disabled="locked" @click="setTxPower('MAX')">
              Jauh
            </button>
          </span>
        </li>
      </ul>
      <p class="form-text mt-1 mb-0">Jangkauan berlaku saat tersambung berikutnya.</p>

      <div v-if="state.wifi.saveFail" class="alert alert-warning py-2 mt-3 mb-0">
        Terhubung, tetapi jaringan gagal disimpan ke flash. Board tidak akan tersambung lagi
        setelah menyala ulang.
      </div>

      <h3 class="h6 fw-medium mt-4 mb-2">Sambungkan ke jaringan</h3>
      <form class="row g-2 align-items-end" autocomplete="off" @submit.prevent="submit">
        <div class="col-12 col-sm">
          <label class="form-label small mb-1" for="ssid">SSID</label>
          <input
            id="ssid"
            v-model="form.ssid"
            class="form-control form-control-sm"
            required
            name="efuel-ssid"
            autocomplete="off"
            spellcheck="false"
            @input="form.auth = ''"
          />
        </div>
        <div v-if="!open" class="col-12 col-sm">
          <label class="form-label small mb-1" for="password">Kata sandi</label>
          <!-- Not type=password: Chrome reads SSID + password as a login form and offers
               saved credentials there, ignoring autocomplete=off. A masked text field is
               not a credential field to the browser, so nothing is offered or saved. -->
          <input
            id="password"
            v-model="password"
            type="text"
            class="form-control form-control-sm masked"
            placeholder="kosongkan jika terbuka"
            name="efuel-key"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
          />
        </div>
        <div v-else class="col-12 col-sm align-self-center">
          <p class="form-text mb-0">Jaringan terbuka: tanpa kata sandi.</p>
        </div>
        <div class="col-12 col-sm-auto">
          <button class="btn btn-primary btn-sm w-100" :disabled="locked || connecting">
            <span
              v-if="connecting"
              class="spinner-border spinner-border-sm me-1"
              aria-hidden="true"
            ></span>
            Hubungkan
          </button>
        </div>
      </form>
      <p class="form-text mb-0">
        Board menyimpan jaringan ini dan tersambung lagi setiap kali menyala. Status diperbarui
        tiap detik; satu percobaan bisa memakan waktu sampai 16 detik.
      </p>
    </div>
  </div>
</template>

<style scoped>
/* Dots without type=password, so the browser sees no credential field. */
.masked {
  -webkit-text-security: disc;
}
</style>

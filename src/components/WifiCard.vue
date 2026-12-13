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
    <div class="card-header d-flex flex-wrap align-items-center gap-2">
      <span class="fw-semibold">WiFi</span>
      <span class="badge" :class="status.css">{{ status.label }}</span>
      <div class="d-flex gap-2 ms-auto">
        <button
          class="btn btn-sm btn-outline-danger"
          :disabled="locked || !linked"
          @click="disconnectWifi"
        >
          Putuskan
        </button>
        <button class="btn btn-sm btn-outline-secondary" :disabled="offline" @click="refreshWifi">
          Segarkan
        </button>
      </div>
    </div>
    <div class="card-body">
      <div v-if="state.via === 'mqtt'" class="alert alert-info py-2 small">
        Lewat MQTT, WiFi hanya bisa dilihat. Hubungkan board dengan USB untuk mengubahnya.
      </div>
      <dl class="row mb-0 small">
        <dt class="col-4 col-sm-3 text-body-secondary fw-normal">IP</dt>
        <dd class="col-8 col-sm-9 font-monospace">{{ state.wifi.ip || '—' }}</dd>
        <dt class="col-4 col-sm-3 text-body-secondary fw-normal">MAC</dt>
        <dd class="col-8 col-sm-9 font-monospace">{{ state.wifi.mac || '—' }}</dd>
        <dt v-if="state.wifi.reason" class="col-4 col-sm-3 text-body-secondary fw-normal">
          Alasan
        </dt>
        <dd v-if="state.wifi.reason" class="col-8 col-sm-9 font-monospace">
          {{ state.wifi.reason }}
        </dd>
      </dl>

      <div v-if="state.wifi.saveFail" class="alert alert-warning py-2 mt-3 mb-0 small">
        Terhubung, tetapi jaringan gagal disimpan ke flash. Board tidak akan tersambung lagi
        setelah menyala ulang.
      </div>

      <div class="d-flex align-items-center gap-2 mt-3 small">
        <span class="text-body-secondary">Jangkauan</span>
        <div class="btn-group btn-group-sm" role="group" aria-label="Daya pancar">
          <button
            type="button"
            class="btn"
            :class="state.tx.level === 'LOW' ? 'btn-primary' : 'btn-outline-secondary'"
            :disabled="locked"
            @click="setTxPower('LOW')"
          >
            Normal
          </button>
          <button
            type="button"
            class="btn"
            :class="state.tx.level === 'MAX' ? 'btn-primary' : 'btn-outline-secondary'"
            :disabled="locked"
            @click="setTxPower('MAX')"
          >
            Jauh
          </button>
        </div>
        <span v-if="state.tx.dbm" class="font-monospace text-body-secondary"
          >{{ state.tx.dbm }} dBm</span
        >
        <span class="text-body-secondary ms-auto d-none d-sm-inline">
          Berlaku saat tersambung berikutnya.
        </span>
      </div>

      <hr />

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

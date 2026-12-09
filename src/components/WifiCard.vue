<script setup>
import { computed, ref } from 'vue';
import { state, form, connectWifi, disconnectWifi, refreshWifi, setTxPower } from '../store.js';

const password = ref('');

const STATUS = {
  CONNECTED: { label: 'Connected', css: 'text-bg-success' },
  CONNECTING: { label: 'Connecting…', css: 'text-bg-warning' },
  DISCONNECTED: { label: 'Disconnected', css: 'text-bg-danger' },
  OFF: { label: 'Off', css: 'text-bg-secondary' },
  NO_SAVED: { label: 'No saved network', css: 'text-bg-secondary' },
  UNKNOWN: { label: 'Unknown', css: 'text-bg-secondary' },
};

const status = computed(() => STATUS[state.wifi.status] ?? STATUS.UNKNOWN);
const offline = computed(() => state.link === 'offline' || state.link === 'opening');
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
    <div class="card-header d-flex align-items-center gap-2">
      <span class="fw-semibold">WiFi</span>
      <span class="badge" :class="status.css">{{ status.label }}</span>
      <button
        class="btn btn-sm btn-outline-danger ms-auto"
        :disabled="offline || !linked"
        @click="disconnectWifi"
      >
        Disconnect
      </button>
      <button class="btn btn-sm btn-outline-secondary" :disabled="offline" @click="refreshWifi">
        Refresh
      </button>
    </div>
    <div class="card-body">
      <dl class="row mb-0 small">
        <dt class="col-4 col-sm-3 text-body-secondary fw-normal">IP</dt>
        <dd class="col-8 col-sm-9 font-monospace">{{ state.wifi.ip || '—' }}</dd>
        <dt class="col-4 col-sm-3 text-body-secondary fw-normal">MAC</dt>
        <dd class="col-8 col-sm-9 font-monospace">{{ state.wifi.mac || '—' }}</dd>
        <dt v-if="state.wifi.reason" class="col-4 col-sm-3 text-body-secondary fw-normal">
          Reason
        </dt>
        <dd v-if="state.wifi.reason" class="col-8 col-sm-9 font-monospace">
          {{ state.wifi.reason }}
        </dd>
      </dl>

      <div v-if="state.wifi.saveFail" class="alert alert-warning py-2 mt-3 mb-0 small">
        Connected, but the network was not saved to flash. It will not come back after a reboot.
      </div>

      <div class="d-flex align-items-center gap-2 mt-3 small">
        <span class="text-body-secondary">Range</span>
        <div class="btn-group btn-group-sm" role="group" aria-label="Transmit power">
          <button
            type="button"
            class="btn"
            :class="state.tx.level === 'LOW' ? 'btn-primary' : 'btn-outline-secondary'"
            :disabled="offline"
            @click="setTxPower('LOW')"
          >
            Normal
          </button>
          <button
            type="button"
            class="btn"
            :class="state.tx.level === 'MAX' ? 'btn-primary' : 'btn-outline-secondary'"
            :disabled="offline"
            @click="setTxPower('MAX')"
          >
            Long
          </button>
        </div>
        <span v-if="state.tx.dbm" class="font-monospace text-body-secondary"
          >{{ state.tx.dbm }} dBm</span
        >
        <span class="text-body-secondary ms-auto d-none d-sm-inline">
          Applies to the next connect.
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
          <label class="form-label small mb-1" for="password">Password</label>
          <!-- Not type=password: Chrome reads SSID + password as a login form and offers
               saved credentials there, ignoring autocomplete=off. A masked text field is
               not a credential field to the browser, so nothing is offered or saved. -->
          <input
            id="password"
            v-model="password"
            type="text"
            class="form-control form-control-sm masked"
            placeholder="leave empty if open"
            name="efuel-key"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
          />
        </div>
        <div v-else class="col-12 col-sm align-self-center">
          <p class="form-text mb-0">Open network: no password is sent.</p>
        </div>
        <div class="col-12 col-sm-auto">
          <button class="btn btn-primary btn-sm w-100" :disabled="offline || connecting">
            <span
              v-if="connecting"
              class="spinner-border spinner-border-sm me-1"
              aria-hidden="true"
            ></span>
            Connect
          </button>
        </div>
      </form>
      <p class="form-text mb-0">
        The board saves this network and reconnects to it on every boot. It answers a connect
        request with nothing, so this card polls the state once a second; an attempt takes up to
        16 s.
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

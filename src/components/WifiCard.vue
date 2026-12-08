<script setup>
import { computed, ref } from 'vue';
import { state, connectWifi, refreshWifi } from '../store.js';

const ssid = ref('');
const password = ref('');

const STATUS = {
  CONNECTED: { label: 'Connected', css: 'text-bg-success' },
  CONNECTING: { label: 'Connecting…', css: 'text-bg-warning' },
  DISCONNECTED: { label: 'Disconnected', css: 'text-bg-danger' },
  NO_SAVED: { label: 'No saved network', css: 'text-bg-secondary' },
  UNKNOWN: { label: 'Unknown', css: 'text-bg-secondary' },
};

const status = computed(() => STATUS[state.wifi.status] ?? STATUS.UNKNOWN);
const offline = computed(() => state.link === 'offline' || state.link === 'opening');
const connecting = computed(() => state.wifi.status === 'CONNECTING');

function submit() {
  connectWifi(ssid.value, password.value);
  password.value = '';
}
</script>

<template>
  <div class="card">
    <div class="card-header d-flex align-items-center gap-2">
      <span class="fw-semibold">WiFi</span>
      <span class="badge" :class="status.css">{{ status.label }}</span>
      <button
        class="btn btn-sm btn-outline-secondary ms-auto"
        :disabled="offline"
        @click="refreshWifi"
      >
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

      <hr />

      <form class="row g-2 align-items-end" @submit.prevent="submit">
        <div class="col-12 col-sm">
          <label class="form-label small mb-1" for="ssid">SSID</label>
          <input id="ssid" v-model="ssid" class="form-control form-control-sm" required />
        </div>
        <div class="col-12 col-sm">
          <label class="form-label small mb-1" for="password">Password</label>
          <input
            id="password"
            v-model="password"
            type="password"
            class="form-control form-control-sm"
            placeholder="leave empty if open"
            autocomplete="off"
          />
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

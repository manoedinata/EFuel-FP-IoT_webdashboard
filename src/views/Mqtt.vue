<script setup>
import { computed, reactive } from 'vue';
import { state, connect, MQTT_KEY } from '../store.js';
import { LINK } from '../labels.js';

// Filled in only by the dev server, from .env.development.local: a build would publish it.
const ENV = import.meta.env;
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(MQTT_KEY)) ?? {};
} catch {
  // Unreadable: start empty.
}
const form = reactive({
  url: ENV.VITE_MQTT_URL ?? '',
  topic: 'efuel/board1',
  username: ENV.VITE_MQTT_USERNAME ?? '',
  password: ENV.VITE_MQTT_PASSWORD ?? '',
  remember: true,
  ...saved,
});

const here = computed(() => state.via === 'mqtt');

function submit() {
  connect({ mqtt: { ...form, topic: form.topic.replace(/\/+$/, '') } });
}
</script>

<template>
  <div class="row g-4">
    <div class="col-12 col-xl-6">
      <div class="card">
        <div class="card-header d-flex align-items-center gap-2">
          <span class="fw-semibold">Broker MQTT</span>
          <span v-if="here" class="badge" :class="LINK[state.link].css">
            {{ LINK[state.link].label }}
          </span>
        </div>
        <form class="card-body" @submit.prevent="submit">
          <fieldset class="row g-2" :disabled="state.link !== 'offline'">
            <div class="col-12">
              <label class="form-label small mb-1" for="mqtt-url">Alamat</label>
              <input
                id="mqtt-url"
                v-model.trim="form.url"
                class="form-control form-control-sm font-monospace"
                placeholder="wss://alamat-broker:8084/mqtt"
                pattern="wss?://.+"
                title="Diawali wss:// atau ws://"
                spellcheck="false"
                required
              />
            </div>
            <div class="col-12">
              <label class="form-label small mb-1" for="mqtt-topic">Prefix topik</label>
              <input
                id="mqtt-topic"
                v-model.trim="form.topic"
                class="form-control form-control-sm font-monospace"
                pattern="[^#+]+"
                title="Tanpa # dan +"
                spellcheck="false"
                required
              />
            </div>
            <div class="col-12 col-sm-6">
              <label class="form-label small mb-1" for="mqtt-user">Username</label>
              <input
                id="mqtt-user"
                v-model.trim="form.username"
                class="form-control form-control-sm"
                autocomplete="username"
                spellcheck="false"
              />
            </div>
            <div class="col-12 col-sm-6">
              <label class="form-label small mb-1" for="mqtt-password">Kata sandi</label>
              <input
                id="mqtt-password"
                v-model="form.password"
                type="password"
                class="form-control form-control-sm"
                autocomplete="current-password"
              />
            </div>
            <div class="col-12 mt-3">
              <div class="form-check mb-3">
                <input id="mqtt-remember" v-model="form.remember" type="checkbox" class="form-check-input" />
                <label class="form-check-label small" for="mqtt-remember">
                  Ingat di perangkat ini dan hubungkan otomatis
                </label>
              </div>
              <button class="btn btn-primary btn-sm">Hubungkan</button>
            </div>
          </fieldset>
          <p v-if="state.link !== 'offline' && !here" class="form-text mb-0 mt-3">
            Board sedang terhubung lewat USB. Putuskan dulu untuk memakai MQTT.
          </p>
          <p v-if="here && state.link === 'stale'" class="alert alert-warning py-2 small mb-0 mt-3">
            Board tidak terhubung ke broker. Halaman ini lanjut sendiri saat board kembali.
          </p>
          <p class="form-text mb-0 mt-3">
            Board harus menyala dan terhubung ke WiFi.
            Jangan pilih “Ingat” di perangkat umum: kata sandi tersimpan di browser ini.
          </p>
        </form>
      </div>
    </div>
  </div>
</template>

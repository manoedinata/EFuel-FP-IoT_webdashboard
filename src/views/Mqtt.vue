<script setup>
import { nextTick, reactive, ref, watch } from 'vue';
import { state, broker, saveBroker } from '../store.js';

const form = reactive({ ...broker });
const saved = ref(false);

watch(form, () => (saved.value = false));

async function submit() {
  saveBroker(form);
  Object.assign(form, broker);
  state.error = '';
  await nextTick(); // past the watcher
  saved.value = true;
}
</script>

<template>
  <div class="row g-4">
    <div class="col-12 col-xl-6">
      <div class="card">
        <div class="card-header fw-semibold">Broker MQTT</div>
        <form class="card-body" @submit.prevent="submit">
          <div class="row g-2">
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
              <button class="btn btn-primary btn-sm">Simpan</button>
              <span class="small text-success-emphasis ms-2" role="status">{{ saved ? 'Tersimpan.' : '' }}</span>
            </div>
          </div>
          <p class="form-text mb-0 mt-3">
            Untuk terhubung, tekan Hubungkan di kanan atas, lalu pilih MQTT. Board harus menyala dan
            terhubung ke WiFi. Perubahan berlaku saat terhubung berikutnya.
            Jangan pilih “Ingat” di perangkat umum: kata sandi tersimpan di browser ini.
          </p>
        </form>
      </div>
    </div>
  </div>
</template>

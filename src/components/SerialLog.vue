<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { state, sendRaw } from '../store.js';

const command = ref('');
const box = ref(null);

const offline = computed(() => state.link === 'offline' || state.link === 'opening');

watch(
  () => state.log.length,
  async () => {
    await nextTick();
    if (box.value) box.value.scrollTop = box.value.scrollHeight;
  },
);

function submit() {
  sendRaw(command.value);
  command.value = '';
}

function time(at) {
  return at.toTimeString().slice(0, 8);
}
</script>

<template>
  <div class="card">
    <div class="card-header d-flex flex-wrap align-items-center gap-2">
      <span class="fw-semibold">Log serial</span>
      <span class="text-body-secondary small d-none d-sm-inline">heartbeat dan polling tidak ditampilkan</span>
      <button
        class="btn btn-sm btn-outline-secondary ms-auto"
        :disabled="!state.log.length"
        @click="state.log.length = 0"
      >
        Bersihkan
      </button>
    </div>
    <div ref="box" class="card-body font-monospace small log overflow-auto">
      <p v-if="!state.log.length" class="text-body-secondary mb-0">Belum ada baris.</p>
      <div v-for="(entry, i) in state.log" :key="i" class="text-nowrap">
        <span class="text-body-secondary">{{ time(entry.at) }}</span>
        <span :class="entry.dir === 'tx' ? 'text-info' : 'text-body-secondary'">
          {{ entry.dir === 'tx' ? ' &gt; ' : ' &lt; ' }}
        </span>
        <span :class="{ 'text-info': entry.dir === 'tx' }">{{ entry.text }}</span>
      </div>
    </div>
    <div class="card-footer border-0 pt-0">
      <form class="d-flex gap-2" @submit.prevent="submit">
        <input
          v-model="command"
          class="form-control form-control-sm font-monospace"
          placeholder="STATUS WIFI"
          spellcheck="false"
          autocomplete="off"
        />
        <button class="btn btn-sm btn-outline-primary" :disabled="offline">
          Kirim
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.log {
  height: 16rem;
  margin: 0.5rem 1rem;
  border-radius: var(--border-radius);
  background-color: var(--surface-sunken);
}
</style>

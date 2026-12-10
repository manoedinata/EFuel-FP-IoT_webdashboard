<script setup>
import { computed } from 'vue';
import { SENSORS } from '../store.js';
import { localIso } from '../recorder.js';

// `latest`: show only that many rows, newest first, for a run still being recorded.
const props = defineProps({ run: Object, latest: Number });

const rows = computed(() =>
  props.latest ? props.run.rows.slice(-props.latest).reverse() : props.run.rows,
);

/** null is a failed read; a run saved before a sensor was added has no entry for it. */
function cell(value) {
  if (value) return value.volts.toFixed(3);
  return value === null ? 'gagal' : '—';
}
</script>

<template>
  <div
    class="table-responsive border rounded"
    :style="{ maxHeight: latest ? '14rem' : '24rem' }"
    tabindex="0"
    role="region"
    :aria-label="`Tabel pembacaan rekaman ${run.id}`"
  >
    <table class="table table-sm table-striped small text-nowrap mb-0">
      <thead style="position: sticky; top: 0">
        <tr>
          <th scope="col">Waktu</th>
          <th scope="col" class="text-end">Detik</th>
          <th scope="col">Fase</th>
          <th v-for="name in SENSORS" :key="name" scope="col" class="text-end">{{ name }} (V)</th>
          <th scope="col">Pompa</th>
        </tr>
      </thead>
      <tbody class="font-monospace">
        <tr v-for="row in rows" :key="row.at">
          <td>{{ localIso(row.at).slice(11, 19) }}</td>
          <td class="text-end">{{ ((row.at - run.startedAt) / 1000).toFixed(1) }}</td>
          <td>{{ row.phase }}</td>
          <td v-for="name in SENSORS" :key="name" class="text-end">{{ cell(row.values[name]) }}</td>
          <td>{{ row.pump || '—' }}</td>
        </tr>
        <tr v-if="!rows.length">
          <td :colspan="SENSORS.length + 4" class="text-body-secondary">Belum ada data.</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

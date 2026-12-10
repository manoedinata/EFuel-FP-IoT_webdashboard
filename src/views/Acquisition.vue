<script setup>
import { computed, onMounted, ref } from 'vue';
import { state, SENSORS } from '../store.js';
import {
  rec,
  PHASES,
  MAX_AUTO_S,
  start,
  nextPhase,
  finish,
  loadRuns,
  removeRun,
  toCsv,
  localIso,
} from '../recorder.js';
import RunChart from '../components/RunChart.vue';
import RunTable from '../components/RunTable.vue';

const NAMES = { baseline: 'Baseline', sampel: 'Sampel', bilas: 'Bilas' };
const NEXT = { baseline: 'Sampel sudah dipasang', sampel: 'Sampel sudah diangkat' };

const deleting = ref(''); // the run whose delete button was pressed once
const viewing = ref(''); // the saved run whose table is open

const elapsed = computed(() =>
  Math.max(0, Math.floor((rec.now - rec.run.phaseAt[rec.run.phase]) / 1000)),
);
const target = computed(() => rec.run.seconds[rec.run.phase]);

onMounted(loadRuns);

function download() {
  const url = URL.createObjectURL(
    new Blob([toCsv([...rec.runs].reverse())], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `efuel-${localIso(Date.now()).slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function remove(id) {
  if (deleting.value !== id) {
    deleting.value = id;
    return;
  }
  deleting.value = '';
  removeRun(id);
}
</script>

<template>
  <div class="row g-4" lang="id">
    <div v-if="rec.error" class="col-12">
      <div class="alert alert-danger d-flex mb-0" role="alert">
        <span>{{ rec.error }}</span>
        <button class="btn-close ms-auto" aria-label="Tutup" @click="rec.error = ''"></button>
      </div>
    </div>

    <div class="col-12 col-xl-5">
      <div class="card">
        <div class="card-header fw-semibold">Run baru</div>
        <form class="card-body" autocomplete="off" @submit.prevent="start">
          <fieldset class="row g-2" :disabled="!!rec.run || rec.starting">
            <div class="col-12 col-sm-6">
              <label class="form-label small mb-1" for="acq-label">Label</label>
              <input id="acq-label" v-model.trim="rec.form.label" class="form-control form-control-sm" required />
            </div>
            <div class="col-12 col-sm-6">
              <label class="form-label small mb-1" for="acq-operator">Operator</label>
              <input id="acq-operator" v-model.trim="rec.form.operator" class="form-control form-control-sm" />
            </div>
            <div class="col-6">
              <label class="form-label small mb-1" for="acq-suhu">Suhu (°C)</label>
              <input id="acq-suhu" v-model="rec.form.suhu" type="number" step="any" class="form-control form-control-sm" />
            </div>
            <div class="col-6">
              <label class="form-label small mb-1" for="acq-kelembapan">Kelembapan (%)</label>
              <input
                id="acq-kelembapan"
                v-model="rec.form.kelembapan"
                type="number"
                step="any"
                min="0"
                max="100"
                class="form-control form-control-sm"
              />
            </div>
            <div class="col-12">
              <label class="form-label small mb-1" for="acq-catatan">Catatan</label>
              <textarea id="acq-catatan" v-model="rec.form.catatan" rows="2" class="form-control form-control-sm"></textarea>
            </div>
            <div v-for="name in PHASES" :key="name" class="col-4">
              <label class="form-label small mb-1" :for="`acq-${name}`">{{ NAMES[name] }} (detik)</label>
              <input
                :id="`acq-${name}`"
                v-model="rec.seconds[name]"
                type="number"
                min="1"
                :max="rec.form.auto && name === 'sampel' ? MAX_AUTO_S : null"
                required
                class="form-control form-control-sm"
              />
            </div>
            <div class="col-12 mt-3">
              <div class="form-check form-switch mb-0">
                <input
                  id="acq-auto"
                  v-model="rec.form.auto"
                  type="checkbox"
                  role="switch"
                  class="form-check-input"
                  aria-describedby="acq-auto-help"
                />
                <label class="form-check-label small" for="acq-auto">Pompa otomatis</label>
              </div>
              <p v-if="rec.form.auto" id="acq-auto-help" class="form-text mb-0">
                Pompa menyala selama fase sampel (maksimal {{ MAX_AUTO_S }} detik), lalu mati saat
                bilas. Saat bilas, pindahkan selang dari gelas ke udara bersih, atau angkat gelasnya.
              </p>
            </div>
            <div class="col-12 mt-3">
              <button class="btn btn-primary btn-sm" :disabled="state.link !== 'online'">
                <i class="bi bi-play-fill me-1"></i>Mulai
              </button>
              <span v-if="state.link !== 'online'" class="small text-body-secondary ms-2">
                Hubungkan board dulu.
              </span>
            </div>
          </fieldset>
        </form>
      </div>
    </div>

    <div class="col-12 col-xl-7">
      <div class="card">
        <div class="card-header d-flex align-items-center gap-2">
          <span class="fw-semibold">Perekaman</span>
          <span v-if="rec.run" class="badge text-bg-danger">Merekam</span>
          <button
            v-if="rec.run"
            class="btn btn-sm btn-outline-danger ms-auto"
            @click="finish('terputus')"
          >
            Hentikan
          </button>
        </div>
        <div class="card-body">
          <p v-if="!rec.run" class="text-body-secondary small mb-0">
            Belum ada run yang berjalan. Isi formulir, lalu tekan Mulai.
          </p>
          <template v-else>
            <div class="d-flex flex-wrap align-items-center gap-3 mb-3">
              <div>
                <div class="small text-body-secondary">
                  Fase {{ PHASES.indexOf(rec.run.phase) + 1 }} dari {{ PHASES.length }}
                </div>
                <div class="h5 mb-0">{{ NAMES[rec.run.phase] }}</div>
              </div>
              <span class="font-monospace h5 mb-0" :class="{ 'text-success': elapsed >= target }">
                {{ elapsed }} / {{ target }} s
              </span>
              <button v-if="NEXT[rec.run.phase] && !rec.run.auto" class="btn btn-primary ms-auto" @click="nextPhase">
                {{ NEXT[rec.run.phase] }}
              </button>
              <span v-else class="small text-body-secondary ms-auto">
                {{ rec.run.phase === 'bilas' ? 'Berhenti sendiri.' : 'Lanjut sendiri.' }}
              </span>
            </div>
            <div
              v-if="rec.run.auto && rec.run.phase === 'bilas'"
              class="alert alert-info py-2 small"
              role="status"
            >
              Pompa mati. Pindahkan selang dari gelas ke udara bersih, atau angkat gelasnya.
            </div>
            <div v-if="state.link === 'stale'" class="alert alert-warning py-2 small">
              Board tidak menjawab. Data tidak terekam sampai board kembali.
            </div>
            <div v-if="rec.run.failures" class="alert alert-warning py-2 small">
              {{ rec.run.failures }} pembacaan sensor gagal. Periksa 5 V di J1 dan versi firmware.
            </div>
            <RunTable class="mb-3" :run="rec.run" :latest="60" />
            <RunChart
              v-for="name in SENSORS"
              :key="name"
              class="mb-3"
              :run="rec.run"
              :sensor="name"
            />
            <div class="small text-body-secondary">
              {{ rec.run.rows.length }} baris · {{ rec.run.label }}
            </div>
          </template>
        </div>
      </div>
    </div>

    <div class="col-12">
      <div class="card">
        <div class="card-header d-flex align-items-center">
          <span class="fw-semibold">Run tersimpan</span>
          <button
            class="btn btn-sm btn-outline-secondary ms-auto"
            :disabled="!rec.runs.length"
            @click="download"
          >
            <i class="bi bi-download me-1"></i>Unduh CSV
          </button>
        </div>
        <p v-if="!rec.runs.length" class="card-body text-body-secondary small mb-0">
          Belum ada run tersimpan.
        </p>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Run</th>
                <th scope="col">Label</th>
                <th scope="col">Operator</th>
                <th scope="col">Status</th>
                <th scope="col" class="text-end">Baris</th>
                <th scope="col" class="text-end">Gagal</th>
                <th scope="col"><span class="visually-hidden">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="run in rec.runs" :key="run.id">
                <tr>
                  <td class="font-monospace small">{{ run.id }}</td>
                  <td>{{ run.label }}</td>
                  <td>{{ run.operator || '—' }}</td>
                  <td>
                    <span
                      class="badge"
                      :class="run.status === 'selesai' ? 'text-bg-success' : 'text-bg-warning'"
                    >
                      {{ run.status }}
                    </span>
                  </td>
                  <td class="text-end font-monospace">{{ run.rows.length }}</td>
                  <td class="text-end font-monospace">{{ run.failures }}</td>
                  <td class="text-end text-nowrap">
                    <button
                      class="btn btn-sm btn-outline-secondary me-1"
                      :aria-label="`Tabel run ${run.id}`"
                      :aria-expanded="viewing === run.id"
                      @click="viewing = viewing === run.id ? '' : run.id"
                    >
                      <i class="bi bi-table"></i>
                    </button>
                    <button
                      class="btn btn-sm"
                      :class="deleting === run.id ? 'btn-danger' : 'btn-outline-danger'"
                      :aria-label="`Hapus run ${run.id}`"
                      @click="remove(run.id)"
                      @blur="deleting = ''"
                    >
                      <template v-if="deleting === run.id">Yakin hapus?</template>
                      <i v-else class="bi bi-trash"></i>
                    </button>
                  </td>
                </tr>
                <tr v-if="viewing === run.id">
                  <td colspan="7"><RunTable :run="run" /></td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { state, SENSORS } from '../store.js';
import {
  rec,
  PHASES,
  MAX_AUTO_S,
  start,
  nextPhase,
  phasesOf,
  phaseAfter,
  finish,
  loadRuns,
  removeRun,
  withRows,
  rowCount,
  toCsv,
} from '../recorder.js';
import { PHASE as NAMES } from '../labels.js';
import RunChart from '../components/RunChart.vue';
import RunTable from '../components/RunTable.vue';

const NEXT = { baseline: 'Sampel sudah dipasang', sampel: 'Sampel sudah diangkat' };

const deleting = ref(''); // the run whose delete button was pressed once
const viewing = ref(''); // the saved run whose table is open

const elapsed = computed(() =>
  Math.max(0, Math.floor((rec.now - rec.run.phaseAt[rec.run.phase]) / 1000)),
);
const target = computed(() => rec.run.seconds[rec.run.phase]);
const phases = computed(() => phasesOf(rec.run));
const next = computed(() => phaseAfter(rec.run));
// With sampel skipped there is no sample to put in place.
const nextLabel = computed(() =>
  rec.run.phase === 'baseline' && next.value === 'bilas' ? 'Mulai bilas' : NEXT[rec.run.phase],
);

onMounted(loadRuns);

async function download(run) {
  if (!(await withRows(run)).rows) return;
  const url = URL.createObjectURL(new Blob([toCsv([run])], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `efuel-${run.id}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function view(run) {
  if (viewing.value === run.id) viewing.value = '';
  else if ((await withRows(run)).rows) viewing.value = run.id;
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
  <div class="row g-3">
    <div v-if="rec.error" class="col-12">
      <div class="alert alert-danger d-flex mb-0" role="alert">
        <span>{{ rec.error }}</span>
        <button class="btn-close ms-auto" aria-label="Tutup" @click="rec.error = ''"></button>
      </div>
    </div>

    <div class="col-12 col-xl-5">
      <div class="card">
        <div class="card-header fw-semibold">Rekaman baru</div>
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
              <label class="form-label small mb-1" for="acq-suhu">Suhu (°C, opsional)</label>
              <input id="acq-suhu" v-model="rec.form.suhu" type="number" step="any" class="form-control form-control-sm" />
            </div>
            <div class="col-6">
              <label class="form-label small mb-1" for="acq-kelembapan">Kelembapan (%, opsional)</label>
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
                :min="name === 'baseline' ? 1 : 0"
                :max="rec.form.auto && name === 'sampel' ? MAX_AUTO_S : null"
                required
                class="form-control form-control-sm"
              />
            </div>
            <p class="col-12 form-text mt-1 mb-0">Isi 0 di Sampel atau Bilas untuk melewatinya.</p>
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
            Belum ada rekaman yang berjalan. Isi formulir, lalu tekan Mulai.
          </p>
          <template v-else>
            <ol class="segmented mb-3" aria-label="Fase">
              <li
                v-for="(name, i) in phases"
                :key="name"
                :class="{ done: i < phases.indexOf(rec.run.phase), active: name === rec.run.phase }"
                :aria-current="name === rec.run.phase ? 'step' : undefined"
              >
                {{ NAMES[name] }}
              </li>
            </ol>
            <div class="d-flex flex-wrap align-items-end gap-3">
              <p class="metric mb-0">
                {{ elapsed }}<small>/ {{ target }} s</small>
              </p>
              <button v-if="next && !rec.run.auto" class="btn btn-primary ms-auto" @click="nextPhase">
                {{ nextLabel }}
              </button>
              <span v-else class="small text-body-secondary ms-auto">
                {{ next ? 'Lanjut sendiri.' : 'Berhenti sendiri.' }}
              </span>
            </div>
            <div class="meter mb-3" role="progressbar" :aria-valuenow="Math.min(elapsed, target)" aria-valuemin="0" :aria-valuemax="target" :aria-label="`Waktu fase ${NAMES[rec.run.phase]}`">
              <span :style="{ width: `${Math.min(100, (elapsed / target) * 100)}%` }"></span>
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
        <div class="card-header fw-semibold">
          Rekaman tersimpan
          <span v-if="rec.noApi" class="small text-body-secondary fw-normal ms-2">
            di browser ini saja: tanpa database di <code>npm run dev</code>
          </span>
        </div>
        <p v-if="!rec.runs.length" class="card-body text-body-secondary small mb-0">
          Belum ada rekaman tersimpan.
        </p>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Rekaman</th>
                <th scope="col">Label</th>
                <th scope="col" class="d-none d-sm-table-cell">Operator</th>
                <th scope="col">Status</th>
                <th scope="col" class="text-end">Baris</th>
                <th scope="col" class="text-end d-none d-sm-table-cell">Gagal</th>
                <th scope="col"><span class="visually-hidden">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="run in rec.runs" :key="run.id">
                <tr>
                  <td class="font-monospace small text-nowrap">{{ run.id }}</td>
                  <td>{{ run.label }}</td>
                  <td class="d-none d-sm-table-cell">{{ run.operator || '—' }}</td>
                  <td>
                    <span
                      class="badge"
                      :class="run.status === 'selesai' ? 'text-bg-success' : 'text-bg-warning'"
                    >
                      {{ run.status }}
                    </span>
                  </td>
                  <td class="text-end font-monospace">{{ rowCount(run) }}</td>
                  <td class="text-end font-monospace d-none d-sm-table-cell">{{ run.failures }}</td>
                  <td class="text-end text-nowrap">
                    <button
                      class="btn btn-sm btn-outline-secondary me-1"
                      :aria-label="`Tabel rekaman ${run.id}`"
                      :aria-expanded="viewing === run.id"
                      @click="view(run)"
                    >
                      <i class="bi bi-table"></i>
                    </button>
                    <button
                      class="btn btn-sm btn-outline-secondary me-1"
                      :aria-label="`Unduh CSV rekaman ${run.id}`"
                      title="Unduh CSV"
                      @click="download(run)"
                    >
                      <i class="bi bi-download"></i>
                    </button>
                    <button
                      class="btn btn-sm"
                      :class="deleting === run.id ? 'btn-danger' : 'btn-outline-danger'"
                      :aria-label="`Hapus rekaman ${run.id}`"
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

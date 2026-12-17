<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { rec, loadRuns, withRows } from '../recorder.js';
import { fromCsv } from '../csv.js';
import { CLASSES, MIN_S, SAMPEL_S, predict, wasTrainedOn } from '../predict.js';
import { PHASE } from '../labels.js';

const chosen = ref(''); // a saved run's id; '' follows the newest one
const loading = ref(false);
const uploaded = ref([]); // runs from CSV files: only on this page, never saved
const uploadError = ref('');

// Uploaded ids get a prefix: the same run may be in the saved list too.
const choices = computed(() => [
  ...uploaded.value.map((run) => ({ key: `csv:${run.id}`, run })),
  ...rec.runs.map((run) => ({ key: run.id, run })),
]);
const picked = computed(
  () => choices.value.find((item) => item.key === chosen.value) ?? choices.value.find((item) => item.run === rec.runs[0]) ?? choices.value[0],
);
const saved = computed(() => picked.value?.run);
const run = computed(() => rec.run ?? saved.value);
const result = computed(() => (run.value?.rows ? predict(run.value) : null));
// Still filling up: the guess may change until the model has all the seconds it reads.
const growing = computed(() => rec.run?.phase === 'sampel' && result.value.seconds < SAMPEL_S - 2);
const short = computed(() => !rec.run && result.value.seconds < SAMPEL_S - 10);

onMounted(loadRuns);

// A run that just ended is the one to show.
watch(
  () => rec.run?.id,
  (id) => id && (chosen.value = ''),
);

// The list from the database has no readings until one is asked for.
watch(
  run,
  async (value) => {
    if (!value || value.rows) return;
    loading.value = true;
    await withRows(value);
    if (run.value?.id === value.id) loading.value = false;
  },
  { immediate: true },
);

async function upload(event) {
  const [file] = event.target.files;
  event.target.value = ''; // so the same file can be picked again
  if (!file) return;
  uploadError.value = '';
  try {
    const runs = fromCsv(await file.text());
    const ids = new Set(runs.map((run) => run.id));
    uploaded.value = [...runs, ...uploaded.value.filter((run) => !ids.has(run.id))];
    chosen.value = `csv:${runs[0].id}`;
  } catch (err) {
    uploadError.value = err.message;
  }
}

const volt = (value) => value.toFixed(2);
</script>

<template>
  <div class="row g-3">
    <div v-if="rec.error" class="col-12">
      <div class="alert alert-danger d-flex mb-0" role="alert">
        <span>{{ rec.error }}</span>
        <button class="btn-close ms-auto" aria-label="Tutup" @click="rec.error = ''"></button>
      </div>
    </div>

    <div class="col-12 col-lg-7">
      <div class="card h-100">
        <div class="card-header d-flex align-items-center gap-2">
          <span class="fw-semibold">Tebakan isi gelas</span>
          <span v-if="rec.run" class="badge text-bg-danger">Merekam</span>
        </div>
        <div class="card-body">
          <div v-if="!rec.run" class="mb-3">
            <label class="form-label small mb-1" for="pred-file">Unggah CSV rekaman</label>
            <input
              id="pred-file"
              class="form-control form-control-sm"
              type="file"
              accept=".csv,text/csv"
              aria-describedby="pred-file-help"
              @change="upload"
            />
            <p id="pred-file-help" class="form-text mb-0">
              Dibaca di browser ini saja, tidak disimpan ke database.
            </p>
            <p v-if="uploadError" class="alert alert-danger py-2 small mt-2 mb-0" role="alert">
              {{ uploadError }}
            </p>
          </div>
          <p v-if="!run" class="text-body-secondary mb-0">
            Belum ada rekaman. Unggah CSV, atau buat rekaman di
            <RouterLink to="/acquisition">Akuisisi data</RouterLink>.
          </p>
          <template v-else>
            <p v-if="rec.run" class="text-body-secondary small mb-3">
              Rekaman berjalan, fase {{ PHASE[rec.run.phase] }}.
            </p>
            <div v-else class="mb-3">
              <label class="form-label small mb-1" for="pred-run">Rekaman</label>
              <select
                id="pred-run"
                class="form-select form-select-sm"
                :value="picked.key"
                @change="chosen = $event.target.value"
              >
                <option v-for="item in choices" :key="item.key" :value="item.key">
                  {{ item.key === item.run.id ? '' : 'CSV · ' }}{{ item.run.id }} · {{ item.run.label }}
                </option>
              </select>
            </div>

            <p v-if="!result" class="text-body-secondary mb-0">
              {{ loading ? 'Memuat data rekaman…' : 'Data rekaman ini tidak bisa dibaca. Pilih rekaman lain.' }}
            </p>

            <template v-else-if="result.missing">
              <p v-if="!rec.run" class="mb-0">
                Rekaman ini tidak bisa ditebak: fase {{ PHASE[result.missing] }} kosong atau terlalu
                pendek. Rekam lagi dengan Baseline dan Sampel {{ SAMPEL_S }} detik.
              </p>
              <p v-else-if="rec.run.phase === 'baseline'" class="mb-0">
                Tebakan muncul setelah {{ MIN_S }} detik fase sampel.
              </p>
              <p v-else class="mb-0">
                Mengumpulkan data sampel: {{ Math.floor(result.seconds) }} dari {{ MIN_S }} detik.
              </p>
            </template>

            <template v-else>
              <div aria-live="polite">
                <p class="metric mb-1">{{ CLASSES[result.kelas] }}</p>
                <p class="text-body-secondary small mb-3">
                  {{ growing ? 'Sementara, masih bisa berubah.' : `Dari ${Math.round(result.seconds)} detik fase sampel.` }}
                </p>
              </div>
              <p v-if="result.kelas === 'asli'" class="alert alert-warning py-2 small">
                Campuran bensin dan air tanpa sabun juga bisa terbaca seperti ini.
              </p>
              <p v-if="short" class="alert alert-warning py-2 small">
                Fase sampel kurang dari {{ SAMPEL_S - 10 }} detik, jadi tebakan ini kurang bisa diandalkan.
              </p>
              <p v-if="wasTrainedOn(run)" class="alert alert-info py-2 small">
                Model belajar dari rekaman ini, jadi hasilnya bukan bukti kemampuan model. Uji dengan
                rekaman baru.
              </p>

              <h2 class="h6 mt-4 mb-2">Pembagian suara model</h2>
              <table class="table table-sm mb-0">
                <thead class="visually-hidden">
                  <tr><th scope="col">Jawaban</th><th scope="col">Suara</th></tr>
                </thead>
                <tbody>
                  <tr v-for="(item, i) in result.votes" :key="item.kelas" :class="{ 'vote-top': !i }">
                    <td>{{ CLASSES[item.kelas] }}</td>
                    <td class="text-end">{{ Math.round(item.share * 100) }}%</td>
                  </tr>
                </tbody>
              </table>
            </template>
          </template>
        </div>
      </div>
    </div>

    <div class="col-12 col-lg-5">
      <div v-if="result?.sensors" class="card mb-3">
        <div class="card-header fw-semibold">Yang dibaca model</div>
        <div class="card-body">
          <table class="table table-sm mb-0">
            <thead>
              <tr>
                <th scope="col">Sensor (V)</th>
                <th scope="col" class="text-end">Baseline</th>
                <th scope="col" class="text-end">Sampel</th>
                <th scope="col" class="text-end">Selisih</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in result.sensors" :key="s.name">
                <td>{{ s.name }}</td>
                <td class="text-end">{{ volt(s.baseline) }}</td>
                <td class="text-end">{{ volt(s.sampel) }}</td>
                <td class="text-end">{{ volt(s.sampel - s.baseline) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-header fw-semibold">Batas kemampuan</div>
        <div class="card-body">
          <ul class="small mb-0 ps-3">
            <li class="mb-2">Campuran bensin dan air tanpa sabun bisa terbaca sebagai bensin.</li>
            <li class="mb-2">Pertalite dan Pertamax tidak dibedakan. Keduanya disebut Bensin.</li>
            <li>Cairan selain air, Pertalite, dan Pertamax tetap dipaksa masuk ke salah satu jawaban.</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The answer with the most votes. The table reads its text colour from this variable. */
.vote-top {
  --bs-table-color-state: var(--bs-success-text-emphasis);
  font-weight: 600;
  text-shadow: 0 0 10px rgba(34, 197, 94, 0.55);
}
[data-bs-theme='dark'] .vote-top {
  --bs-table-color-state: #4ade80;
  text-shadow: 0 0 8px rgba(74, 222, 128, 0.9), 0 0 20px rgba(74, 222, 128, 0.55);
}
</style>

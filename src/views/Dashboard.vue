<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { RouterLink } from 'vue-router';
import { state, SENSORS, watchSensors } from '../store.js';
import { rec, loadRuns, PHASES, phasesOf, rowCount } from '../recorder.js';
import { LINK, WIFI, PUMP, PHASE, uptime } from '../labels.js';
import PageTitle from '../components/PageTitle.vue';
import RigDiagram from '../components/RigDiagram.vue';
import RunGauge from '../components/RunGauge.vue';
import SensorsChart from '../components/SensorsChart.vue';

const dot = (css) => css.replace('text-bg-', 'bg-'); // the badge colour, as a dot

const facts = computed(() => [
  { icon: 'bi-hdd', label: 'Board', value: LINK[state.link].label, dot: dot(LINK[state.link].css) },
  { icon: 'bi-link', label: 'Koneksi', value: { serial: 'USB', mqtt: 'MQTT' }[state.via] ?? '—' },
  { icon: 'bi-clock', label: 'Aktif', value: uptime(state.uptimeMs) || '—' },
  { icon: 'bi-droplet', label: 'Pompa', value: (PUMP[state.pump] ?? PUMP.UNKNOWN).label, dot: dot((PUMP[state.pump] ?? PUMP.UNKNOWN).css) },
  { icon: 'bi-wifi', label: 'WiFi', value: (WIFI[state.wifi.status] ?? WIFI.UNKNOWN).label, dot: dot((WIFI[state.wifi.status] ?? WIFI.UNKNOWN).css) },
  { icon: 'bi-geo-alt', label: 'IP', value: state.wifi.ip || '—' },
]);

const phases = computed(() => (rec.run ? phasesOf(rec.run) : PHASES));
const current = computed(() => phases.value.indexOf(rec.run?.phase));

const run = computed(() => rec.run ?? rec.runs[0]);
const elapsed = computed(() =>
  rec.run ? Math.max(0, Math.floor((rec.now - rec.run.phaseAt[rec.run.phase]) / 1000)) : null,
);
const target = computed(() => rec.run?.seconds[rec.run.phase]);

const clock = (at) => new Date(at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/** Errors first, then the run going on, then the latest saved runs. */
const events = computed(() => {
  const list = [];
  if (rec.error) list.push({ tone: 'danger', title: 'Rekaman bermasalah', sub: rec.error });
  if (state.error) list.push({ tone: 'warning', title: 'Board', sub: state.error });
  for (const name of SENSORS) {
    const { error } = state.sensors[name];
    if (error) list.push({ tone: 'warning', title: `${name} gagal dibaca`, sub: error });
  }
  if (state.link === 'offline') {
    list.push({
      tone: 'info',
      title: 'Board terputus',
      sub: state.supported ? 'Tekan Hubungkan, lalu pilih USB atau MQTT.' : 'Tekan Hubungkan, lalu pilih MQTT.',
    });
  }
  if (rec.run) {
    list.push({ tone: 'accent', title: `Merekam: ${rec.run.label || 'tanpa label'}`, sub: PHASE[rec.run.phase], at: rec.run.startedAt });
  }
  for (const r of rec.runs.slice(0, 4)) {
    list.push({
      tone: r.status === 'selesai' ? 'success' : 'danger',
      title: r.label || 'Tanpa label',
      sub: `${r.id} · ${r.status}`,
      at: r.startedAt,
    });
  }
  return list;
});

onMounted(loadRuns);
onUnmounted(watchSensors());
</script>

<template>
  <div class="dash">
    <section class="dash-hero">
      <PageTitle />
      <RigDiagram />
    </section>

    <aside class="dash-side">
      <div class="dash-period">
        <span class="text-body-secondary">Fase:</span>
        <ol class="run-phases" aria-label="Fase rekaman">
          <li
            v-for="(name, i) in phases"
            :key="name"
            :class="{ done: i < current, now: i === current }"
            :aria-current="i === current ? 'step' : undefined"
          >
            {{ PHASE[name] }}
          </li>
        </ol>
      </div>

      <div class="card dash-gauge">
        <div class="card-body p-3">
          <div class="dash-card-head">
            <h2>Akuisisi data</h2>
            <RouterLink to="/acquisition" class="dash-go" aria-label="Buka Akuisisi data">
              <i class="bi bi-arrows-angle-expand"></i>
            </RouterLink>
          </div>
          <RunGauge />
          <ul class="dash-facts">
            <li v-for="f in facts" :key="f.label">
              <span class="dash-fact-icon"><i class="bi" :class="f.icon"></i></span>
              <span class="text-body-secondary">{{ f.label }}</span>
              <span class="ms-auto text-end">
                <span v-if="f.dot" class="dash-dot" :class="f.dot"></span>{{ f.value }}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </aside>

    <div class="dash-metrics">
      <div class="card dash-metric">
        <div class="card-body p-3">
          <div class="dash-card-head">
            <h2>Waktu fase</h2>
            <RouterLink to="/acquisition" class="dash-go" aria-label="Buka Akuisisi data">
              <i class="bi bi-arrow-up-right"></i>
            </RouterLink>
          </div>
          <p class="dash-big">{{ elapsed ?? '—' }}<small>s</small></p>
          <div class="dash-foot">
            <span>{{ rec.run ? PHASE[rec.run.phase] : 'Tidak merekam' }}</span>
            <span v-if="target">Target {{ target }} s</span>
          </div>
          <div class="dash-bar">
            <span :style="{ width: `${target ? Math.min(100, (elapsed / target) * 100) : 0}%` }"></span>
          </div>
        </div>
      </div>

      <div class="card dash-metric">
        <div class="card-body p-3">
          <div class="dash-card-head">
            <h2>Baris data</h2>
            <RouterLink to="/acquisition" class="dash-go" aria-label="Buka Akuisisi data">
              <i class="bi bi-arrow-up-right"></i>
            </RouterLink>
          </div>
          <p class="dash-big">{{ run ? rowCount(run) : '—' }}<small>baris</small></p>
          <div class="dash-foot">
            <span>{{ rec.run ? 'Rekaman berjalan' : run ? 'Rekaman terakhir' : 'Belum ada rekaman' }}</span>
          </div>
        </div>
      </div>

      <div class="card dash-metric">
        <div class="card-body p-3">
          <div class="dash-card-head">
            <h2>Gagal baca</h2>
            <RouterLink to="/sensors" class="dash-go" aria-label="Buka Data sensor">
              <i class="bi bi-arrow-up-right"></i>
            </RouterLink>
          </div>
          <p class="dash-big">{{ rec.run ? rec.run.failures : '—' }}<small>kali</small></p>
          <div class="dash-foot">
            <span v-if="rec.run">dari {{ rowCount(rec.run) * SENSORS.length }} bacaan</span>
            <span v-else>Hanya saat merekam</span>
          </div>
        </div>
      </div>

      <div class="card dash-metric">
        <div class="card-body p-3">
          <div class="dash-card-head">
            <h2>Rekaman</h2>
            <RouterLink to="/acquisition" class="dash-go" aria-label="Buka Akuisisi data">
              <i class="bi bi-arrow-up-right"></i>
            </RouterLink>
          </div>
          <p class="dash-big">{{ rec.runs.length }}<small>tersimpan</small></p>
          <div class="dash-foot">
            <span>Unduh CSV di Akuisisi data</span>
          </div>
        </div>
      </div>
    </div>

    <div class="card dash-chart">
      <div class="card-body d-flex flex-column p-3">
        <div class="dash-card-head">
          <h2><i class="bi bi-activity me-2"></i>Data sensor</h2>
          <RouterLink to="/sensors" class="dash-go" aria-label="Buka Data sensor">
            <i class="bi bi-arrows-angle-expand"></i>
          </RouterLink>
        </div>
        <SensorsChart />
      </div>
    </div>

    <div class="card dash-events">
      <div class="card-body d-flex flex-column p-3">
        <div class="dash-card-head">
          <h2><i class="bi bi-folder2 me-2"></i>Peristiwa</h2>
        </div>
        <ul class="dash-event-list">
          <li v-for="(e, i) in events" :key="i" :class="`tone-${e.tone}`">
            <span class="dash-event-dot"></span>
            <span class="flex-grow-1 min-w-0">
              <span class="d-block fw-medium text-truncate">{{ e.title }}</span>
              <span class="d-block small text-body-secondary text-break">{{ e.sub }}</span>
            </span>
            <span v-if="e.at" class="small text-body-secondary text-nowrap">{{ clock(e.at) }}</span>
          </li>
          <li v-if="!events.length" class="tone-info">
            <span class="dash-event-dot"></span>
            <span class="small text-body-secondary">Belum ada peristiwa.</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style>
.dash {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
}

.dash-side,
.dash-metrics {
  display: grid;
  gap: 1rem;
  align-content: start;
}

.dash-metrics {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.dash-hero {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Short enough that the run panel and the bottom row show without much scrolling. */
.dash-hero .rig {
  width: min(100%, calc(56dvh * 800 / 460));
  min-width: min(100%, 36rem);
}

/* The shot's Weekly/Monthly/Yearly toggle, here showing where the run is. */
.dash-period {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.run-phases {
  display: flex;
  gap: 0.25rem;
  margin: 0;
  padding: 0.25rem;
  list-style: none;
  border-radius: 50rem;
  background-color: var(--surface-panel);
  box-shadow: var(--card-shadow);
}

.run-phases li {
  padding: 0.375rem 0.875rem;
  border-radius: 50rem;
  color: var(--ink-muted);
}

.run-phases li.done {
  color: var(--ink-secondary);
}

.run-phases li.now {
  color: var(--surface-panel);
  background-color: var(--ink-primary);
}

.dash-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.dash-card-head h2 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 500;
}

.dash-go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.5rem;
  background-color: var(--surface-sunken);
  color: var(--ink-secondary);
  font-size: 0.75rem;
}

.dash-go:hover {
  color: #fff;
  background-color: var(--accent-vivid);
}

.dash-facts {
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
}

.dash-facts li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
}

.dash-facts li + li {
  border-top: 1px solid var(--bs-border-color);
}

.dash-fact-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.5rem;
  background-color: var(--surface-sunken);
  color: var(--ink-secondary);
  font-size: 0.8125rem;
}

.dash-dot {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  margin-right: 0.375rem;
  border-radius: 50%;
}

.dash-big {
  margin: 0.25rem 0 0.75rem;
  font-size: 2rem;
  font-weight: 300;
  letter-spacing: -0.02em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.dash-big small {
  margin-left: 0.375rem;
  font-size: 0.8125rem;
  letter-spacing: 0;
  color: var(--ink-muted);
}

.dash-foot {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--ink-muted);
}

/* The shot's progress bar: a solid fill, then a hatched track for what is left. */
.dash-bar {
  margin-top: 0.75rem;
  height: 0.5rem;
  border-radius: 50rem;
  background: repeating-linear-gradient(-45deg, var(--bs-border-color) 0 2px, transparent 2px 6px);
  overflow: hidden;
}

.dash-bar span {
  display: block;
  height: 100%;
  border-radius: 50rem;
  background: linear-gradient(90deg, #fdba74, var(--accent-vivid));
  transition: width 0.5s ease;
}

.dash-event-list {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
  scrollbar-width: thin;
}

.dash-event-list li {
  --tone: var(--bs-secondary);
  display: flex;
  align-items: flex-start;
  gap: 0.625rem;
  padding: 0.625rem 0.75rem;
  border: 1px solid color-mix(in srgb, var(--tone) 30%, transparent);
  border-radius: var(--border-radius);
  background-color: color-mix(in srgb, var(--tone) 8%, transparent);
}

.dash-event-list .tone-danger { --tone: var(--bs-danger); }
.dash-event-list .tone-warning { --tone: var(--bs-warning); }
.dash-event-list .tone-success { --tone: var(--bs-success); }
.dash-event-list .tone-accent { --tone: var(--accent-vivid); }
.dash-event-list .tone-info { --tone: var(--bs-info); }

.dash-event-dot {
  flex-shrink: 0;
  width: 0.5rem;
  height: 0.5rem;
  margin-top: 0.4rem;
  border-radius: 2px;
  background-color: var(--tone);
}

/* Drawing and run panel on top; metrics, chart and events along the bottom. */
@media (min-width: 992px) {
  .dash {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2.2fr) minmax(0, 1.8fr);
    grid-template-areas:
      'hero hero hero side'
      'metrics metrics chart events';
  }

  .dash-hero { grid-area: hero; }
  .dash-side { grid-area: side; }
  .dash-metrics { grid-area: metrics; }
  .dash-chart { grid-area: chart; }
  .dash-events { grid-area: events; }

  /* The events card takes the row's height from its neighbours and scrolls. */
  .dash-events {
    height: 0;
    min-height: 100%;
  }

  .dash-events .card-body {
    min-height: 0;
  }
}
</style>

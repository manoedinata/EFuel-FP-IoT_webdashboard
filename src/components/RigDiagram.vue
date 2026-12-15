<script setup>
import { RouterLink } from 'vue-router';
import { state, SENSORS } from '../store.js';
import { PUMP } from '../labels.js';

// The drawing is 800 × 460 and the box keeps that shape, so a callout placed at
// x/8 %, y/4.6 % sits on the same point as the SVG line that leads to it.
const W = 800;
const H = 460;
const PIPE_Y = 320;
const PUMP_X = 180;
const CALLOUT_Y = 120; // the bottom edge of the top row of callouts
const sensors = SENSORS.map((name, i) => {
  const x = 330 + i * 50; // on top of the chamber
  const to = 120 + i * 140; // the callouts spread over the whole width
  const bend = i === 0 || i === 4 ? 172 : 158; // so that no two leader lines cross
  return { name, x, to, d: `M ${x} 190 V ${bend} H ${to} V ${CALLOUT_Y}` };
});

/** What the small line under a sensor's name says. */
function condition(s) {
  if (s.error) return s.error;
  return s.volts == null ? 'Belum ada data' : 'Terbaca';
}
</script>

<template>
  <div class="rig" :class="{ 'pump-on': state.pump === 'ON' }">
    <svg :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
      <defs>
        <linearGradient id="rig-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fb8a3c" />
          <stop offset="1" stop-color="#e2580f" />
        </linearGradient>
        <linearGradient id="rig-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#d9d9dc" />
          <stop offset="0.45" stop-color="#ffffff" />
          <stop offset="1" stop-color="#bdbdc2" />
        </linearGradient>
      </defs>

      <ellipse class="rig-floor" cx="400" cy="398" rx="370" ry="30" />

      <!-- Air in, through the pump, through the chamber, out. -->
      <path class="rig-pipe" :d="`M 40 ${PIPE_Y} H 140 M 220 ${PIPE_Y} H 290 M 570 ${PIPE_Y} H 740`" />
      <path class="rig-flow" :d="`M 40 ${PIPE_Y} H 140 M 220 ${PIPE_Y} H 290 M 570 ${PIPE_Y} H 740`" />
      <path class="rig-arrow" :d="`M 730 ${PIPE_Y - 10} L 744 ${PIPE_Y} L 730 ${PIPE_Y + 10}`" />
      <text class="rig-label" x="40" :y="PIPE_Y + 32">Masuk</text>
      <text class="rig-label" x="744" :y="PIPE_Y + 32" text-anchor="end">Buang</text>

      <g class="rig-pump">
        <rect :x="PUMP_X - 46" :y="PIPE_Y + 34" width="92" height="14" rx="4" class="rig-foot" />
        <circle :cx="PUMP_X" :cy="PIPE_Y" r="42" fill="url(#rig-metal)" />
        <circle :cx="PUMP_X" :cy="PIPE_Y" r="26" class="rig-pump-face" />
        <g class="rig-impeller" :style="{ transformOrigin: `${PUMP_X}px ${PIPE_Y}px` }">
          <path
            :d="`M ${PUMP_X} ${PIPE_Y - 18} V ${PIPE_Y + 18} M ${PUMP_X - 18} ${PIPE_Y} H ${PUMP_X + 18}`"
          />
        </g>
        <circle :cx="PUMP_X" :cy="PIPE_Y" r="5" class="rig-dot" />
      </g>
      <path class="rig-leader" :d="`M ${PUMP_X} ${PIPE_Y + 48} V 372`" />

      <rect x="290" y="232" width="280" height="130" rx="26" fill="url(#rig-body)" />
      <rect x="306" y="248" width="248" height="10" rx="5" class="rig-shine" />
      <text class="rig-chamber-label" x="430" y="318" text-anchor="middle">Ruang sensor</text>
      <rect x="310" y="362" width="240" height="20" rx="6" class="rig-foot" />

      <g v-for="s in sensors" :key="s.name">
        <path class="rig-leader" :d="s.d" />
        <rect :x="s.x - 15" y="196" width="30" height="38" rx="7" fill="url(#rig-metal)" class="rig-sensor" />
        <circle :cx="s.x" cy="190" r="6" class="rig-dot" :class="{ idle: state.sensors[s.name].volts == null }" />
      </g>
    </svg>

    <RouterLink
      v-for="s in sensors"
      :key="s.name"
      to="/sensors"
      class="rig-callout"
      :style="{ left: `${s.to / 8}%`, top: `${CALLOUT_Y / 4.6}%` }"
    >
      <span class="rig-callout-head">
        <span>
          <span class="rig-callout-name">{{ s.name }}</span>
          <span class="rig-callout-sub" :class="{ 'text-warning-emphasis': state.sensors[s.name].error }">
            {{ condition(state.sensors[s.name]) }}
          </span>
        </span>
        <i class="bi bi-arrow-up-right rig-callout-go"></i>
      </span>
      <span class="rig-callout-value">
        {{ state.sensors[s.name].volts?.toFixed(3) ?? '—' }}<small>V</small>
      </span>
    </RouterLink>

    <RouterLink
      to="/pump"
      class="rig-callout rig-callout-below"
      :style="{ left: `${PUMP_X / 8}%`, top: `${372 / 4.6}%` }"
    >
      <span class="rig-callout-head">
        <span>
          <span class="rig-callout-name">Pompa</span>
          <span class="rig-callout-sub">Perintah terakhir</span>
        </span>
        <i class="bi bi-arrow-up-right rig-callout-go"></i>
      </span>
      <span class="rig-callout-value">{{ (PUMP[state.pump] ?? PUMP.UNKNOWN).label }}</span>
    </RouterLink>
  </div>
</template>

<style>
.rig {
  position: relative;
  aspect-ratio: 800 / 460;
  width: 100%;
  margin: auto;
  container-type: inline-size;
}

.rig svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.rig-floor {
  fill: none;
  stroke: var(--bs-border-color);
  stroke-width: 1.5;
}

.rig-pipe {
  fill: none;
  stroke: var(--bs-border-color);
  stroke-width: 12;
  stroke-linecap: round;
}

.rig-flow {
  fill: none;
  stroke: transparent;
  stroke-width: 3;
  stroke-dasharray: 6 10;
  stroke-linecap: round;
}

.rig-arrow {
  fill: none;
  stroke: var(--ink-muted);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rig-label {
  fill: var(--ink-muted);
  font-size: 15px;
}

.rig-foot {
  fill: var(--ink-secondary);
  opacity: 0.35;
}

.rig-pump > circle:nth-of-type(1),
.rig-sensor {
  stroke: rgba(0, 0, 0, 0.12);
  stroke-width: 1;
}

.rig-pump-face {
  fill: #3f3f46;
}

.rig-impeller path {
  stroke: #d4d4d8;
  stroke-width: 5;
  stroke-linecap: round;
}

.rig-shine {
  fill: #fff;
  opacity: 0.25;
}

.rig-chamber-label {
  fill: #fff;
  font-size: 17px;
  font-weight: 500;
}

.rig-dot {
  fill: var(--accent-vivid);
  stroke: var(--surface-panel);
  stroke-width: 2;
}

.rig-dot.idle {
  fill: var(--ink-muted);
}

.rig-leader {
  fill: none;
  stroke: var(--ink-muted);
  stroke-opacity: 0.6;
  stroke-width: 1.25;
}

/* The pump on: the flow runs and the impeller turns. */
.pump-on .rig-flow {
  stroke: var(--accent-vivid);
  animation: rig-flow 0.8s linear infinite;
}

.pump-on .rig-impeller path {
  stroke: var(--accent-vivid);
}

.pump-on .rig-impeller {
  animation: rig-spin 1s linear infinite;
}

@keyframes rig-flow {
  to {
    stroke-dashoffset: -16;
  }
}

@keyframes rig-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pump-on .rig-flow,
  .pump-on .rig-impeller {
    animation: none;
  }
}

/* A callout's bottom edge sits on the end of its leader line. */
.rig-callout {
  position: absolute;
  transform: translate(-50%, -100%);
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  width: 16cqw;
  padding: 0.625rem 0.75rem;
  border-radius: var(--border-radius-lg);
  background-color: var(--surface-panel);
  box-shadow: var(--box-shadow-lg);
  color: var(--ink-primary);
  text-decoration: none;
  line-height: 1.25;
}

[data-bs-theme='dark'] .rig-callout {
  border: 1px solid var(--bs-border-color);
}

.rig-callout:hover {
  color: var(--ink-primary);
}

.rig-callout:hover .rig-callout-go {
  color: var(--surface-panel);
  background-color: var(--accent-vivid);
}

.rig-callout-below {
  transform: translate(-50%, 0);
  width: auto;
  min-width: 16cqw;
}

.rig-callout-below .rig-callout-sub {
  max-width: none;
}

.rig-callout-head {
  display: flex;
  justify-content: space-between;
  gap: 0.25rem;
}

.rig-callout-name {
  display: block;
  font-size: 0.8125rem;
  font-weight: 500;
}

.rig-callout-sub {
  display: block;
  font-size: 0.6875rem;
  color: var(--ink-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 11cqw;
}

.rig-callout-go {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 0.375rem;
  background-color: var(--surface-sunken);
  color: var(--ink-secondary);
  font-size: 0.6875rem;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.rig-callout-value {
  font-size: 1.5rem;
  font-weight: 300;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.rig-callout-value small {
  margin-left: 0.25rem;
  font-size: 0.75rem;
  color: var(--ink-muted);
}

/* Five callouts do not fit across a narrow drawing: the sensor chart gives the values. */
@container (max-width: 640px) {
  .rig-callout {
    display: none;
  }
}
</style>

import { createRouter, createWebHashHistory } from 'vue-router';
import Dashboard from './views/Dashboard.vue';
import Wifi from './views/Wifi.vue';
import Pump from './views/Pump.vue';
import Sensors from './views/Sensors.vue';
import Acquisition from './views/Acquisition.vue';
import Mqtt from './views/Mqtt.vue';
import SerialLog from './components/SerialLog.vue';

// Hash history: the built site is served from any subpath, with no server rewrites.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: Dashboard,
      meta: {
        title: 'Dasbor',
        icon: 'bi-speedometer2',
        description: 'Ringkasan sensor, board, pompa, WiFi, dan rekaman.',
      },
    },
    {
      path: '/wifi',
      component: Wifi,
      meta: {
        title: 'WiFi',
        icon: 'bi-wifi',
        description: 'Hubungkan board ke jaringan nirkabel.',
      },
    },
    {
      path: '/pump',
      component: Pump,
      meta: {
        title: 'Pompa',
        icon: 'bi-droplet',
        description: 'Nyalakan atau matikan pompa.',
      },
    },
    {
      path: '/sensors',
      component: Sensors,
      meta: {
        title: 'Data sensor',
        icon: 'bi-activity',
        description: 'Tegangan tiap sensor gas saat ini.',
      },
    },
    {
      path: '/acquisition',
      component: Acquisition,
      meta: {
        title: 'Akuisisi data',
        icon: 'bi-table',
        description: 'Rekam data sensor berlabel, lalu unduh sebagai CSV.',
      },
    },
    {
      path: '/mqtt',
      component: Mqtt,
      meta: {
        title: 'MQTT',
        icon: 'bi-cloud',
        description: 'Pengaturan broker untuk terhubung ke board lewat internet.',
      },
    },
    {
      path: '/serial',
      component: SerialLog,
      meta: {
        title: 'Log serial',
        icon: 'bi-code-slash',
        description: 'Pesan dari dan ke board, dan kotak untuk mengirim perintah sendiri.',
      },
    },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

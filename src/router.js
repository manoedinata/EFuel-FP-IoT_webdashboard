import { createRouter, createWebHashHistory } from 'vue-router';
import Dashboard from './views/Dashboard.vue';
import Wifi from './views/Wifi.vue';
import Pump from './views/Pump.vue';
import Sensors from './views/Sensors.vue';
import Acquisition from './views/Acquisition.vue';
import Prediction from './views/Prediction.vue';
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
        ownTitle: true, // the page puts the title beside its run panel, as in the Dribbble shot
        description: 'Ringkasan sensor, board, pompa, WiFi, dan rekaman.',
      },
    },
    {
      path: '/wifi',
      component: Wifi,
      meta: {
        title: 'WiFi',
        description: 'Hubungkan board ke jaringan nirkabel.',
      },
    },
    {
      path: '/pump',
      component: Pump,
      meta: {
        title: 'Pompa',
        description: 'Nyalakan atau matikan pompa.',
      },
    },
    {
      path: '/sensors',
      component: Sensors,
      meta: {
        title: 'Data sensor',
        description: 'Tegangan tiap sensor gas saat ini.',
      },
    },
    {
      path: '/acquisition',
      component: Acquisition,
      meta: {
        title: 'Akuisisi data',
        description: 'Rekam data sensor berlabel, lalu unduh sebagai CSV.',
      },
    },
    {
      path: '/prediction',
      component: Prediction,
      meta: {
        title: 'Prediksi',
        description: 'Tebak isi gelas dari rekaman: air, bensin, atau campurannya.',
      },
    },
    {
      path: '/serial',
      component: SerialLog,
      meta: {
        title: 'Log serial',
        description: 'Pesan dari dan ke board, dan kotak untuk mengirim perintah sendiri.',
      },
    },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

import { createRouter, createWebHashHistory } from 'vue-router';
import Dashboard from './views/Dashboard.vue';
import Wifi from './views/Wifi.vue';
import Pump from './views/Pump.vue';
import Sensors from './views/Sensors.vue';
import Acquisition from './views/Acquisition.vue';
import SerialLog from './components/SerialLog.vue';

// Hash history: the built site is served from any subpath, with no server rewrites.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: Dashboard,
      meta: {
        title: 'Dashboard',
        icon: 'bi-speedometer2',
        description: 'Sensors, board, pump, WiFi and recordings at a glance.',
      },
    },
    {
      path: '/wifi',
      component: Wifi,
      meta: {
        title: 'WiFi',
        icon: 'bi-wifi',
        description: 'Connect the board to a wireless network.',
      },
    },
    {
      path: '/pump',
      component: Pump,
      meta: {
        title: 'Pompa',
        icon: 'bi-droplet',
        description: 'Switch the pump on or off.',
      },
    },
    {
      path: '/sensors',
      component: Sensors,
      meta: {
        title: 'Data sensor',
        icon: 'bi-activity',
        description: 'Live voltage from each gas sensor.',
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
      path: '/serial',
      component: SerialLog,
      meta: {
        title: 'Serial log',
        icon: 'bi-code-slash',
        description: 'Messages to and from the board, and a box to send your own.',
      },
    },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

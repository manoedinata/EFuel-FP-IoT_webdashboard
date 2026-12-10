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
    { path: '/', component: Dashboard, meta: { title: 'Dashboard', icon: 'bi-speedometer2' } },
    { path: '/wifi', component: Wifi, meta: { title: 'WiFi', icon: 'bi-wifi' } },
    { path: '/pump', component: Pump, meta: { title: 'Pompa', icon: 'bi-droplet' } },
    { path: '/sensors', component: Sensors, meta: { title: 'Data sensor', icon: 'bi-activity' } },
    {
      path: '/acquisition',
      component: Acquisition,
      meta: { title: 'Akuisisi data', icon: 'bi-table' },
    },
    { path: '/serial', component: SerialLog, meta: { title: 'Serial log', icon: 'bi-code-slash' } },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

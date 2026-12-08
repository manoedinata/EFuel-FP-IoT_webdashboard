import { createRouter, createWebHashHistory } from 'vue-router';
import Dashboard from './views/Dashboard.vue';
import WifiCard from './components/WifiCard.vue';
import SerialLog from './components/SerialLog.vue';

// Hash history: the built site is served from any subpath, with no server rewrites.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Dashboard, meta: { title: 'Dashboard', icon: 'bi-speedometer2' } },
    { path: '/wifi', component: WifiCard, meta: { title: 'WiFi', icon: 'bi-wifi' } },
    { path: '/serial', component: SerialLog, meta: { title: 'Serial log', icon: 'bi-code-slash' } },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

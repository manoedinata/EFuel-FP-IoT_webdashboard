import '@fontsource-variable/inter';
import './styles/scss/main.scss';
import { createApp } from 'vue';
import App from './App.vue';
import Login from './views/Login.vue';
import { router } from './router.js';
import { loggedIn } from './auth.js';

// Offline or a server error: the login page says so when it is used.
loggedIn()
  .catch(() => false)
  .then((ok) => (ok ? createApp(App).use(router) : createApp(Login)).mount('#app'));

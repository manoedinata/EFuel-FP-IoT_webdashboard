<script setup>
import { computed, onMounted, ref } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import ConnectionBar from './components/ConnectionBar.vue';
import { state, restoreConnection } from './store.js';
import { SidebarManager } from './ui/sidebar.js';
import { ThemeManager } from './ui/theme-manager.js';

const route = useRoute();
// The nav is the route table, so a new page only has to be added to the router.
const pages = useRouter().options.routes.filter((r) => r.meta);
const title = computed(() => route.meta.title ?? '');

const theme = ref(null);
const sidebar = ref(null);

onMounted(() => {
  theme.value = new ThemeManager();
  sidebar.value = new SidebarManager();
  restoreConnection();
});
</script>

<template>
  <a href="#main-content" class="skip-link">Skip to main content</a>

  <div class="admin-app">
    <div id="admin-wrapper" class="admin-wrapper">
      <header class="admin-header">
        <nav class="navbar navbar-expand-lg bg-body border-bottom">
          <div class="container-fluid">
            <RouterLink class="navbar-brand d-flex align-items-center" to="/">
              <i class="bi bi-hdd text-primary me-2 fs-4"></i>
              <span class="h4 mb-0 fw-bold text-primary-emphasis">EFuel</span>
            </RouterLink>

            <button
              class="hamburger-menu"
              type="button"
              data-sidebar-toggle
              aria-label="Toggle sidebar"
            >
              <i class="bi bi-list"></i>
            </button>

            <div class="navbar-nav flex-row ms-auto align-items-center gap-2">
              <ConnectionBar />
              <button
                class="btn btn-outline-secondary"
                type="button"
                title="Toggle theme"
                aria-label="Toggle theme"
                @click="theme?.toggleTheme()"
              >
                <i class="bi bi-sun-fill theme-icon-light"></i>
                <i class="bi bi-moon-fill theme-icon-dark d-none"></i>
              </button>
            </div>
          </div>
        </nav>
      </header>

      <aside id="admin-sidebar" class="admin-sidebar">
        <div class="sidebar-content">
          <nav class="sidebar-nav">
            <ul class="nav flex-column" @click="sidebar?.closeMobile()">
              <li v-for="page in pages" :key="page.path" class="nav-item">
                <RouterLink :to="page.path" class="nav-link" exact-active-class="active">
                  <i class="bi" :class="page.meta.icon"></i>
                  <span>{{ page.meta.title }}</span>
                </RouterLink>
              </li>
            </ul>
          </nav>
        </div>
      </aside>

      <div class="sidebar-backdrop" aria-hidden="true"></div>

      <main id="main-content" class="admin-main">
        <div class="container-fluid p-4">
          <div class="d-flex justify-content-between align-items-center mb-4">
            <div>
              <h1 class="h3 mb-0">{{ title }}</h1>
              <p class="text-muted mb-0">
                <template v-if="state.device">{{ state.device }} over USB serial</template>
                <template v-else-if="state.supported">
                  Connect opens the browser's port picker, where the board is listed under its
                  fixed USB name, &ldquo;USB JTAG/serial debug unit&rdquo;.
                </template>
                <template v-else>ESP32-C3 over USB serial</template>
              </p>
            </div>
          </div>

          <div v-if="!state.supported" class="alert alert-danger">
            This browser has no Web Serial API. Open the dashboard in Chrome, Edge or another
            Chromium browser.
          </div>
          <div v-else-if="state.error" class="alert alert-warning d-flex">
            <span>{{ state.error }}</span>
            <button class="btn-close ms-auto" aria-label="Dismiss" @click="state.error = ''"></button>
          </div>

          <RouterView />
        </div>
      </main>

      <footer class="admin-footer">
        <div class="container-fluid">
          <p class="mb-0 text-muted">EFuel dashboard &middot; theme by Colorlib (Metis, MIT)</p>
        </div>
      </footer>
    </div>
  </div>
</template>

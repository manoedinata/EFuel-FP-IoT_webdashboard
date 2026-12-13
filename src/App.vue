<script setup>
import { computed, onMounted, ref } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import ConnectionBar from './components/ConnectionBar.vue';
import { state, restoreConnection } from './store.js';
import { logOut } from './auth.js';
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
  <a href="#main-content" class="skip-link">Lompat ke konten utama</a>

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
              aria-label="Buka atau tutup menu"
            >
              <i class="bi bi-list"></i>
            </button>

            <div class="navbar-nav flex-row ms-auto align-items-center gap-1 gap-sm-2">
              <ConnectionBar />
              <button
                class="btn btn-outline-secondary"
                type="button"
                title="Ganti tema"
                aria-label="Ganti tema"
                @click="theme?.toggleTheme()"
              >
                <i class="bi bi-sun-fill theme-icon-light"></i>
                <i class="bi bi-moon-fill theme-icon-dark d-none"></i>
              </button>
              <button
                class="btn btn-outline-secondary"
                type="button"
                title="Keluar"
                aria-label="Keluar"
                @click="logOut"
              >
                <i class="bi bi-box-arrow-right"></i>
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
        <div class="container-fluid p-3 p-md-4">
          <div class="d-flex justify-content-between align-items-center mb-4">
            <div>
              <h1 class="h3 mb-0">{{ title }}</h1>
              <p class="text-muted mb-0">{{ route.meta.description }}</p>
            </div>
          </div>

          <div v-if="!state.supported && state.link === 'offline'" class="alert alert-warning">
            Browser ini tidak mendukung koneksi USB. Pakai MQTT, atau buka dasbor di Chrome, Edge, atau browser
            Chromium lain.
          </div>
          <div v-else-if="state.error" class="alert alert-warning d-flex">
            <span>{{ state.error }}</span>
            <button class="btn-close ms-auto" aria-label="Tutup" @click="state.error = ''"></button>
          </div>

          <RouterView />
        </div>
      </main>

      <footer class="admin-footer">
        <div class="container-fluid">
          <p class="mb-0 text-muted">Dasbor EFuel &middot; tema oleh Colorlib (Metis, MIT)</p>
        </div>
      </footer>
    </div>
  </div>
</template>

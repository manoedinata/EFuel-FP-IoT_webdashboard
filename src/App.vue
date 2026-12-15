<script setup>
import { onMounted, ref } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import ConnectionBar from './components/ConnectionBar.vue';
import PageTitle from './components/PageTitle.vue';
import { state, restoreConnection } from './store.js';
import { logOut } from './auth.js';
import { ThemeManager } from './ui/theme-manager.js';

const route = useRoute();
// The nav is the route table, so a new page only has to be added to the router.
const pages = useRouter().options.routes.filter((r) => r.meta);

const theme = ref(null);

onMounted(() => {
  theme.value = new ThemeManager();
  restoreConnection();
});
</script>

<template>
  <a href="#main-content" class="skip-link">Lompat ke konten utama</a>

  <div class="admin-app">
    <div id="admin-wrapper" class="admin-wrapper">
      <header class="admin-header">
        <div class="app-bar">
          <RouterLink class="app-brand" to="/">
            <span class="app-logo"><i class="bi bi-hdd"></i></span>
            <span>EFuel</span>
          </RouterLink>

          <nav class="app-tabs" aria-label="Halaman">
            <RouterLink
              v-for="page in pages"
              :key="page.path"
              :to="page.path"
              class="app-tab"
              exact-active-class="active"
            >
              {{ page.meta.title }}
            </RouterLink>
          </nav>

          <div class="app-actions">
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
      </header>

      <main id="main-content" class="admin-main">
        <div class="container-fluid px-3 px-md-4 pb-3 pb-md-4 pt-2">
          <!-- The title moves with its page, so the whole page is one transition. -->
          <RouterView v-slot="{ Component }">
            <Transition name="page" mode="out-in">
              <div :key="route.path" class="page">
                <div v-if="!route.meta.ownTitle" class="d-flex justify-content-between align-items-center mb-4">
                  <PageTitle />
                </div>

                <div v-if="!state.supported && state.link === 'offline'" class="alert alert-warning">
                  Browser ini tidak mendukung koneksi USB. Pakai MQTT, atau buka dasbor di Chrome, Edge, atau
                  browser Chromium lain.
                </div>
                <div v-else-if="state.error" class="alert alert-warning d-flex">
                  <span>{{ state.error }}</span>
                  <button class="btn-close ms-auto" aria-label="Tutup" @click="state.error = ''"></button>
                </div>

                <component :is="Component" />
              </div>
            </Transition>
          </RouterView>
        </div>
      </main>
    </div>
  </div>
</template>

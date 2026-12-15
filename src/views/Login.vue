<script setup>
import { ref } from 'vue';
import { logIn } from '../auth.js';

const password = ref('');
const error = ref('');
const busy = ref(false);

async function submit() {
  busy.value = true;
  try {
    error.value = await logIn(password.value);
  } catch (err) {
    error.value = err.message;
  }
  busy.value = false;
  if (!error.value) location.reload();
}
</script>

<template>
  <main class="container py-5" style="max-width: 24rem">
    <h1 class="app-brand mb-1">
      <span class="app-logo"><i class="bi bi-hdd"></i></span>
      <span>EFuel</span>
    </h1>
    <p class="app-title mt-3">Masuk</p>
    <form class="card card-body p-4" @submit.prevent="submit">
      <label class="form-label small mb-1" for="login-password">Kata sandi dasbor</label>
      <input
        id="login-password"
        v-model="password"
        type="password"
        autocomplete="current-password"
        class="form-control mb-3"
        :aria-invalid="!!error"
        aria-describedby="login-error"
        required
        autofocus
      />
      <p v-if="error" id="login-error" class="text-danger small" role="alert">{{ error }}</p>
      <button class="btn btn-primary" :disabled="busy">
        <i class="bi bi-box-arrow-in-right me-1"></i>Masuk
      </button>
    </form>
  </main>
</template>

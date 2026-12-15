<script setup>
import { useRoute } from 'vue-router';

const route = useRoute();
</script>

<template>
  <div>
    <p class="small text-body-secondary mb-1"><i class="bi bi-folder2 me-2"></i>EFuel / {{ route.meta.title }}</p>
    <h1 class="app-title">{{ route.meta.title }}</h1>
    <p class="text-body-secondary mb-0">{{ route.meta.description }}</p>
  </div>
</template>

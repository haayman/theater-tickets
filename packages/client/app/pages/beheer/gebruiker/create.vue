<template>
  <BeheerUserEdit v-model:user="user" />
</template>

<script setup lang="ts">
import { User } from "~/models/User";

const user = ref(new User());
</script>

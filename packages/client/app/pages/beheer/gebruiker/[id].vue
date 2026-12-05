<template>
  <BeheerUserEdit v-if="user" v-model:user="user" />
  <v-alert v-else-if="error" type="error">{{ error }}</v-alert>
</template>

<script setup lang="ts">
import { type IUser, User } from "~/models/User";

const user = ref<User>();
const error = ref("");
const route = useRoute();
const { get } = useAPI();

onMounted(async () => {
  try {
    user.value = new User(await get<IUser>(`/user/${route.params.id}`));
  } catch (exception) {
    error.value = parseError(exception);
  }
});
</script>

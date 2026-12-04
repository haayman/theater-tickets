<template>
  <v-form ref="form" class="user-edit" @submit.prevent="save">
    <PageHeader :title="user.id ? user.name || 'Gebruiker' : 'Nieuwe gebruiker'">
      <!-- :active: de link naar het overzicht is "actief" op elke pagina eronder -->
      <v-btn variant="text" :to="{ name: 'beheer-gebruiker' }" :active="false">Annuleren</v-btn>
      <v-btn type="submit" color="primary" :loading="saving">{{ user.id ? "Opslaan" : "Toevoegen" }}</v-btn>
    </PageHeader>

    <v-alert v-if="error" type="error" class="mb-6">{{ error }}</v-alert>

    <section class="edit-section tt-panel">
      <h2 class="edit-section__title">Gegevens</h2>
      <div class="user-edit__fields">
        <v-text-field v-model="user.name" label="Naam" :rules="[required]" />
        <v-text-field v-model="user.email" label="E-mail" type="email" :rules="[required, email]" />
        <v-text-field v-model="user.username" label="Gebruikersnaam" autocomplete="off" :rules="[required]" />
        <v-select
          v-model="user.role"
          :items="roleOptions"
          label="Rol"
          :disabled="isSelf"
        />
      </div>
    </section>

  </v-form>
</template>

<script setup lang="ts">
import type { User } from "~/models/User";
import { RoleList } from "~/models/Role";

/** de gebruiker wordt hier bewerkt (v-model:user) */
const user = defineModel<User>("user", { required: true });

const { post, put } = useAPI();
const router = useRouter();
const { user: me } = useAuth();

const form = ref<{ validate: () => Promise<{ valid: boolean }> }>();
const error = ref("");
const saving = ref(false);

const roleOptions = RoleList.map((role) => ({ value: role.id, title: role.description }));
/** de ingelogde beheerder bewerkt zichzelf */
const isSelf = computed(() => !!user.value.id && user.value.id === me.value?.id);

async function save() {
  const result = await form.value?.validate();
  if (result && !result.valid) return;

  saving.value = true;
  error.value = "";
  try {
    const current = user.value;
    if (current.id) {
      await put(`/user/${current.id}`, current.toJSON());
      useNotifyBus.emit({ message: `Gebruiker "${current.name}" opgeslagen` });
    } else {
      // een wachtwoord stuurt de API niet mee: dat stelt de gebruiker zelf in
      await post(`/user/`, { ...current.toJSON(), password: undefined });
      useNotifyBus.emit({ message: `Gebruiker "${current.name}" toegevoegd; er is een mail gestuurd naar ${current.email}` });
    }
    router.push({ name: "beheer-gebruiker" });
  } catch (exception) {
    error.value = parseError(exception);
  } finally {
    saving.value = false;
  }
}
</script>

<style lang="scss">
.user-edit {
  max-width: 900px;
}

/* twee velden naast elkaar, op mobiel onder elkaar */
.user-edit__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 24px;
}

@media (max-width: 700px) {
  .user-edit__fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

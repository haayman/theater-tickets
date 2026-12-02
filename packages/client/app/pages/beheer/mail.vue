<template>
  <div class="container">
    <v-card>
      <v-card-title>Verstuur e-mail naar klanten</v-card-title>

      <v-card-text>
        <v-form @submit.prevent="submit">
          <v-checkbox
            v-for="uitvoering in uitvoeringen"
            :key="uitvoering.id ?? undefined"
            v-model="uitvoeringIds"
            :value="uitvoering.id"
            :label="`${uitvoering.toString()} (${uitvoering.gereserveerd} gereserveerd)`"
          />

          <v-text-field v-model="subject" label="Onderwerp" required />

          <v-textarea v-model="content" label="Inhoud" required />

          <v-checkbox v-model="test" label="Test verzending" />

          <v-btn :disabled="!valid" color="primary" type="submit">Versturen</v-btn>
        </v-form>
      </v-card-text>
    </v-card>

    <v-card v-if="result" class="mt-3">
      <v-card-title>Resultaat</v-card-title>

      <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
      <v-card-text v-html="result" />
    </v-card>

    <v-alert v-if="error" color="error">{{ error }}</v-alert>
  </div>
</template>

<script setup lang="ts">
import { useStorage } from "@vueuse/core";
import { type IUitvoering, Uitvoering } from "~/models/Uitvoering";
import { SanitizedHTML } from "~/types/SanitizedHTML";

definePageMeta({
  middleware: "admin",
});

const { get, post } = useAPI();

const defaultMessage = `Hallo <%=naam%>,

Je kunt hier je bestelling <a href="<%=reservering.getEditLink()%>">wijzigen</a>
`;

const uitvoeringen = ref<Uitvoering[]>([]);
const uitvoeringIds = ref<number[]>([]);
const subject = useStorage("customMailSubject", "");
const content = useStorage("customMailContent", defaultMessage);
const test = ref(true);
const error = ref("");
const result = ref<SanitizedHTML>();

const valid = computed(() => subject.value && content.value && uitvoeringIds.value.length);

onMounted(async () => {
  const data = await get<IUitvoering[]>("/uitvoering");
  uitvoeringen.value = data.map((u) => new Uitvoering(u) as Uitvoering & { id: string });
});

async function submit() {
  try {
    const data = await post<string>("/mail", {
      uitvoeringIds: uitvoeringIds.value,
      subject: subject.value,
      content: content.value,
      test: test.value,
    });
    // het voorbeeld bevat gegevens die bezoekers zelf invullen
    result.value = SanitizedHTML.from(data);
    // this.$notify("mail verstuurd");
  } catch (e) {
    error.value = parseError(e);
  }
}

</script>

<style scoped>
textarea {
  min-height: 20rem;
}
</style>

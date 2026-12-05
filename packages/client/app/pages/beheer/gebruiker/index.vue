<template>
  <div>
    <PageHeader title="Gebruikers">
      <v-btn :to="{ name: 'beheer-gebruiker-create' }" color="primary" prepend-icon="mdi-plus">
        Gebruiker toevoegen
      </v-btn>
    </PageHeader>

    <div v-if="users.length" class="users tt-panel">
      <div v-for="user in users" :key="user.id" class="user-row" @click="edit(user)">
        <span class="user-row__avatar" aria-hidden="true">{{ initials(user) }}</span>

        <div class="user-row__main">
          <div class="user-row__name">
            {{ user.name }}
            <span v-if="isSelf(user)" class="user-row__self">(jij)</span>
          </div>
          <div class="user-row__meta">
            <span>{{ user.username }}</span>
            <span v-if="user.email">{{ user.email }}</span>
          </div>
        </div>

        <v-chip size="small" variant="tonal" :color="roleColor(user.role)" label class="user-row__role">
          {{ roleTitle(user.role) }}
        </v-chip>

        <div class="user-row__actions">
          <v-tooltip text="Bewerken" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :to="{ name: 'beheer-gebruiker-id', params: { id: user.id } }"
                icon="mdi-pencil-outline"
                variant="text"
                size="small"
                aria-label="Bewerken"
                @click.stop
              />
            </template>
          </v-tooltip>
          <v-tooltip :text="isSelf(user) ? 'Jezelf kun je niet verwijderen' : 'Verwijderen'" location="top">
            <template #activator="{ props: tooltipProps }">
              <!-- span: een uitgeschakelde knop krijgt geen hover, de tooltip dan wel -->
              <span v-bind="tooltipProps">
                <v-btn
                  icon="mdi-delete-outline"
                  variant="text"
                  size="small"
                  aria-label="Verwijderen"
                  :disabled="isSelf(user)"
                  @click.stop="remove(user)"
                />
              </span>
            </template>
          </v-tooltip>
        </div>
      </div>
    </div>

    <p v-else-if="!loading" class="users__empty">Nog geen gebruikers.</p>
  </div>
</template>

<script setup lang="ts">
import { type IUser, User } from "~/models/User";
import { RoleList } from "~/models/Role";

const { get, del } = useAPI();
const router = useRouter();
const { user: me } = useAuth();

const users = ref<User[]>([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const data = await get<IUser[]>("/user");
    users.value = (data || []).map((user) => new User(user));
  } finally {
    loading.value = false;
  }
});

const isSelf = (user: User) => user.id === me.value?.id;

/** bv. "AH" voor Arjen Haayman; anders de eerste letter van de gebruikersnaam */
function initials(user: User) {
  const words = (user.name || user.username || "?").trim().split(/\s+/);
  const letters = words.length > 1 ? words[0]![0]! + words.at(-1)![0]! : words[0]!.slice(0, 1);
  return letters.toUpperCase();
}

const roleTitle = (role?: string) => RoleList.find((item) => item.id === role)?.description ?? role;

function roleColor(role?: string) {
  if (role === "admin") return "primary";
  if (role === "kassa") return "warning";
  return undefined;
}

function edit(user: User) {
  router.push({ name: "beheer-gebruiker-id", params: { id: user.id } });
}

async function remove(user: User) {
  if (!confirm(`Weet je zeker dat je ${user.name} wilt verwijderen?`)) return;
  try {
    await del(`/user/${user.id}`);
    users.value = users.value.filter((other) => other.id !== user.id);
    useNotifyBus.emit({ message: `Gebruiker "${user.name}" verwijderd` });
  } catch (error) {
    useNotifyBus.emit({ message: `Verwijderen lukte niet: ${parseError(error)}`, type: "error" });
  }
}
</script>

<style lang="scss">
.users {
  overflow: hidden;
  max-width: 900px;
}

/* letters | naam en gegevens | rol | knoppen */
.user-row {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 16px;
  padding: 12px 20px;
  cursor: pointer;

  & + & {
    border-top: 1px solid var(--tt-border);
  }

  &:hover {
    background: var(--tt-tint);
  }
}

.user-row__avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--tt-tint);
  color: rgb(var(--v-theme-primary));
  font-weight: 700;
  font-size: 0.9rem;
}

.user-row__name {
  font-weight: 700;
}

.user-row__self {
  font-weight: 400;
  opacity: 0.6;
}

.user-row__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
  font-size: 0.85rem;
  opacity: 0.75;
  overflow-wrap: anywhere;

  span + span::before {
    content: "·";
    margin-right: 6px;
  }
}

.user-row__actions {
  display: flex;
  gap: 4px;
}

.users__empty {
  font-style: italic;
  opacity: 0.7;
}

/* mobiel: rol en knoppen onder de naam */
@media (max-width: 600px) {
  .user-row {
    grid-template-columns: 40px minmax(0, 1fr) auto;
    gap: 8px 12px;
  }

  .user-row__role {
    grid-column: 2;
    justify-self: start;
  }

  .user-row__actions {
    grid-column: 3;
    grid-row: 1;
  }
}
</style>

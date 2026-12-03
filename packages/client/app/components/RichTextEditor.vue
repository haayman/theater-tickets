<template>
  <div class="rich-text" :class="{ 'rich-text--focused': focused }">
    <span class="rich-text__label">{{ label }}</span>

    <div v-if="editor" class="rich-text__toolbar" role="toolbar" :aria-label="`Opmaak van ${label}`">
      <v-tooltip v-for="action in actions" :key="action.label" :text="action.label" location="top">
        <template #activator="{ props: tooltipProps }">
          <v-btn
            v-bind="tooltipProps"
            :icon="action.icon"
            :aria-label="action.label"
            :aria-pressed="action.active()"
            :class="{ 'rich-text__button--active': action.active() }"
            variant="text"
            size="small"
            density="comfortable"
            @click="action.run()"
          />
        </template>
      </v-tooltip>
    </div>

    <EditorContent :editor="editor" class="rich-text__content" :style="{ '--rich-text-min-height': minHeight }" />
  </div>
</template>

<script setup lang="ts">
import { EditorContent, useEditor } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";

/**
 * Tekst met eenvoudige opmaak (vet, cursief, kop, lijsten, links) als HTML.
 * Wat de editor maakt valt binnen wat SanitizedHTML toelaat. Oudere, gewone
 * tekst wordt bij het openen omgezet naar alinea's (plainTextToHtml).
 */
const model = defineModel<string | undefined>({ default: "" });

const { label, minHeight = "4em" } = defineProps<{
  label: string;
  /** hoogte van het lege tekstvak, bv. "6em" */
  minHeight?: string;
}>();

const focused = ref(false);

const editor = useEditor({
  content: plainTextToHtml(model.value),
  extensions: [
    StarterKit.configure({
      // alleen wat in een omschrijving zinvol is
      heading: { levels: [3] },
      code: false,
      codeBlock: false,
      blockquote: false,
      horizontalRule: false,
      strike: false,
      // geen lege alinea achter een lijst of kop in de opgeslagen html
      trailingNode: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    }),
  ],
  onUpdate: ({ editor: current }) => {
    model.value = current.isEmpty ? "" : current.getHTML();
  },
  onFocus: () => (focused.value = true),
  onBlur: () => (focused.value = false),
});

// van buiten veranderd (bv. een andere voorstelling geladen): in de editor zetten
watch(model, (value) => {
  const current = editor.value;
  if (!current) return;
  const html = plainTextToHtml(value);
  if (html === current.getHTML() || (!html && current.isEmpty)) return;
  current.commands.setContent(html, { emitUpdate: false });
});

/** een link maken, wijzigen of (met een leeg adres) weghalen */
function editLink() {
  const current = editor.value;
  if (!current) return;
  const previous = current.getAttributes("link").href ?? "";
  const href = window.prompt("Adres van de link (leeg: link weghalen)", previous);
  if (href === null) return;
  const chain = current.chain().focus().extendMarkRange("link");
  if (href.trim()) chain.setLink({ href: href.trim() }).run();
  else chain.unsetLink().run();
}

const actions = computed(() => {
  const current = editor.value;
  if (!current) return [];
  const chain = () => current.chain().focus();
  return [
    { label: "Vet", icon: "mdi-format-bold", active: () => current.isActive("bold"), run: () => chain().toggleBold().run() },
    { label: "Cursief", icon: "mdi-format-italic", active: () => current.isActive("italic"), run: () => chain().toggleItalic().run() },
    {
      label: "Tussenkop",
      icon: "mdi-format-header-3",
      active: () => current.isActive("heading", { level: 3 }),
      run: () => chain().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "Opsomming",
      icon: "mdi-format-list-bulleted",
      active: () => current.isActive("bulletList"),
      run: () => chain().toggleBulletList().run(),
    },
    {
      label: "Genummerde lijst",
      icon: "mdi-format-list-numbered",
      active: () => current.isActive("orderedList"),
      run: () => chain().toggleOrderedList().run(),
    },
    { label: "Link", icon: "mdi-link-variant", active: () => current.isActive("link"), run: editLink },
  ];
});
</script>

<style lang="scss">
/* lijkt op een outlined tekstveld van Vuetify: label in de rand, werkbalk bovenin */
.rich-text {
  position: relative;
  margin-bottom: 22px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.38);
  border-radius: 4px;
  transition: border-color 0.15s;

  &:hover {
    border-color: rgba(var(--v-theme-on-surface), 0.87);
  }

  &--focused,
  &--focused:hover {
    border-color: rgb(var(--v-theme-primary));
    box-shadow: 0 0 0 1px rgb(var(--v-theme-primary));
  }
}

.rich-text__label {
  position: absolute;
  top: -0.6em;
  left: 12px;
  padding: 0 4px;
  font-size: 0.75rem;
  line-height: 1.2;
  background: rgb(var(--v-theme-surface));
  color: rgba(var(--v-theme-on-surface), 0.7);

  .rich-text--focused & {
    color: rgb(var(--v-theme-primary));
  }
}

.rich-text__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 8px 8px 4px;
  border-bottom: 1px solid var(--tt-border);
}

.rich-text__button--active {
  color: rgb(var(--v-theme-primary));
  background: var(--tt-tint);
}

.rich-text__content .tiptap {
  min-height: var(--rich-text-min-height);
  padding: 12px 16px;
  outline: none;
  line-height: 1.6;

  > :first-child {
    margin-top: 0;
  }

  p,
  ul,
  ol {
    margin: 0 0 0.6em;
  }

  ul,
  ol {
    padding-left: 1.4em;
  }

  h3 {
    font-size: 1.05rem;
    margin: 0.8em 0 0.3em;
  }

  a {
    color: rgb(var(--v-theme-primary));
    text-decoration: underline;
  }
}
</style>

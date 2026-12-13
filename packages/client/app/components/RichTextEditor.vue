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

      <!-- een afbeelding gekozen (klik erop): de positie -->
      <template v-if="imageSelected()">
        <span class="rich-text__separator" aria-hidden="true" />
        <v-tooltip v-for="position in positions" :key="position.label" :text="position.label" location="top">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              v-bind="tooltipProps"
              :icon="position.icon"
              :aria-label="position.label"
              :aria-pressed="selectedAlign() === position.align"
              :class="{ 'rich-text__button--active': selectedAlign() === position.align }"
              variant="text"
              size="small"
              density="comfortable"
              @click="setLayout({ align: position.align })"
            />
          </template>
        </v-tooltip>

        <!-- naast de tekst: de maat -->
        <template v-if="selectedAlign()">
          <span class="rich-text__separator" aria-hidden="true" />
          <v-tooltip v-for="size in sizes" :key="size.label" :text="size.label" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :icon="size.icon"
                :aria-label="size.label"
                :aria-pressed="selectedSize() === size.size"
                :class="{ 'rich-text__button--active': selectedSize() === size.size }"
                variant="text"
                size="small"
                density="comfortable"
                @click="setLayout({ size: size.size })"
              />
            </template>
          </v-tooltip>
        </template>
      </template>

      <!-- open blijven bij uit- en inklappen; na het invoegen dicht -->
      <v-menu v-if="fields.length" v-model="menuOpen" location="bottom start" :close-on-content-click="false">
        <template #activator="{ props: menuProps }">
          <v-btn
            v-bind="menuProps"
            prepend-icon="mdi-code-braces"
            variant="text"
            size="small"
            class="rich-text__insert"
          >
            Veld invoegen
          </v-btn>
        </template>
        <v-list density="compact" class="rich-text__fields">
          <template v-for="group in fieldGroups" :key="group.name">
            <!-- een kopje boven elke groep (Bezoeker, Voorstelling, …); een ingeklapte groep klap je uit -->
            <v-list-subheader v-if="group.name && isOpenGroup(group.name)" class="rich-text__group">
              {{ group.name }}
            </v-list-subheader>
            <v-list-item
              v-else-if="group.name"
              class="rich-text__group rich-text__group--toggle"
              :append-icon="expandedGroups.includes(group.name) ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              @click="toggleGroup(group.name)"
            >
              {{ group.name }}
            </v-list-item>
            <template v-if="!group.name || isOpenGroup(group.name) || expandedGroups.includes(group.name)">
              <v-list-item v-for="field in group.fields" :key="field.key" @click="insertField(field)">
                {{ field.label }}
              </v-list-item>
            </template>
          </template>
        </v-list>
      </v-menu>
    </div>

    <p v-if="insertError" class="rich-text__error" role="alert">{{ insertError }}</p>

    <EditorContent :editor="editor" class="rich-text__content" :style="{ '--rich-text-min-height': minHeight }" />
  </div>
</template>

<script setup lang="ts">
import { EditorContent, Extension, Node, VueNodeViewRenderer, useEditor } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";
import RichTextField from "./RichTextField.vue";
import { EDITOR_FIELDS, type EditorField } from "~/types/EditorField";

/**
 * Tekst met eenvoudige opmaak (vet, cursief, kop, lijsten, links) als HTML.
 * Wat de editor maakt valt binnen wat SanitizedHTML toelaat. Oudere, gewone
 * tekst wordt bij het openen omgezet naar alinea's (plainTextToHtml).
 */
const model = defineModel<string | undefined>({ default: "" });

const {
  label,
  minHeight = "4em",
  fields = [],
  lineBreakOnEnter = false,
  headings = true,
  openGroups = undefined,
} = defineProps<{
  label: string;
  /** hoogte van het lege tekstvak, bv. "6em" */
  minHeight?: string;
  /** velden die je kunt invoegen; zonder velden is er geen knop voor */
  fields?: EditorField[];
  /** Enter geeft een regeleinde (<br>) in plaats van een nieuwe alinea, zoals in een mail */
  lineBreakOnEnter?: boolean;
  /** tussenkoppen (h3) toestaan; niet in een mail */
  headings?: boolean;
  /** groepen velden die in het menu open staan; de rest is ingeklapt. Zonder: alles open */
  openGroups?: string[];
}>();

/**
 * een veld in de tekst: één blokje dat je alleen in zijn geheel kunt weghalen
 * of verslepen. In de html: <span data-field="naam">Naam</span>; de server
 * vervangt het. Een afbeelding heeft ook een positie: data-align="left" of
 * "right" (anders over de volle breedte), en dan een maat: data-size="small"
 * of "large" (anders middel). In de editor toont RichTextField het veld.
 */
const FieldNode = Node.create({
  name: "field",
  group: "inline",
  inline: true,
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      key: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-field"),
        renderHTML: (attributes) => ({ "data-field": attributes.key }),
      },
      label: { default: "", parseHTML: (element) => element.textContent, renderHTML: () => ({}) },
      align: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-align"),
        renderHTML: (attributes) => (attributes.align ? { "data-align": attributes.align } : {}),
      },
      size: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-size"),
        renderHTML: (attributes) => (attributes.size ? { "data-size": attributes.size } : {}),
      },
    };
  },
  addNodeView: () => VueNodeViewRenderer(RichTextField),
  parseHTML: () => [{ tag: "span[data-field]" }],
  renderHTML: ({ node, HTMLAttributes }) => ["span", HTMLAttributes, node.attrs.label],
});

/**
 * Enter in een gewone alinea: een <br>. In een lijst of kop niet: daar maakt
 * Enter een nieuw punt of een nieuwe alinea, zoals altijd.
 */
const LineBreakOnEnter = Extension.create({
  name: "lineBreakOnEnter",
  // vóór de standaardafhandeling van Enter
  priority: 1000,
  addKeyboardShortcuts: () => ({
    Enter: ({ editor: current }) =>
      current.isActive("paragraph") && !current.isActive("listItem") && current.commands.setHardBreak(),
  }),
});

const focused = ref(false);
/** waarom een veld niet ingevoegd kon worden (bv. geen afbeelding bekend) */
const insertError = ref("");

// voor RichTextField: de afbeelding of melding bij een veld
provide(
  EDITOR_FIELDS,
  computed(() => fields),
);
// andere velden (bv. andere uitvoeringen gekozen): de oude melding geldt niet meer
watch(
  () => fields,
  () => (insertError.value = ""),
);

const editor = useEditor({
  content: plainTextToHtml(model.value),
  extensions: [
    StarterKit.configure({
      // alleen wat in een omschrijving zinvol is
      heading: headings ? { levels: [3] } : false,
      code: false,
      codeBlock: false,
      blockquote: false,
      horizontalRule: false,
      strike: false,
      // geen lege alinea achter een lijst of kop in de opgeslagen html
      trailingNode: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    }),
    FieldNode,
    ...(lineBreakOnEnter ? [LineBreakOnEnter] : []),
  ],
  // een schermlezer noemt het tekstvak bij zijn label
  editorProps: {
    attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label },
  },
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

const menuOpen = ref(false);
/** ingeklapte groepen die de gebruiker heeft uitgeklapt */
const expandedGroups = ref<string[]>([]);

/** de velden per groep, in de volgorde van de lijst */
const fieldGroups = computed(() => {
  const groups: { name?: string; fields: EditorField[] }[] = [];
  for (const field of fields) {
    const last = groups.at(-1);
    if (last && last.name === field.group) last.fields.push(field);
    else groups.push({ name: field.group, fields: [field] });
  }
  return groups;
});

const isOpenGroup = (name: string) => !openGroups || openGroups.includes(name);

function toggleGroup(name: string) {
  expandedGroups.value = expandedGroups.value.includes(name)
    ? expandedGroups.value.filter((expanded) => expanded !== name)
    : [...expandedGroups.value, name];
}

function insertField(field: EditorField) {
  menuOpen.value = false;
  insertError.value = field.error ?? "";
  if (field.error) return;
  editor.value?.chain().focus().insertContent({ type: "field", attrs: { key: field.key, label: field.label } }).run();
}

const positions = [
  { label: "Links, met de tekst ernaast", icon: "mdi-format-float-left", align: "left" },
  { label: "Over de volle breedte", icon: "mdi-format-float-none", align: null },
  { label: "Rechts, met de tekst ernaast", icon: "mdi-format-float-right", align: "right" },
] as const;

/** is er een veld met een afbeelding gekozen (aangeklikt)? */
function imageSelected() {
  const current = editor.value;
  if (!current?.isActive("field")) return false;
  const key = current.getAttributes("field").key;
  return fields.some((field) => field.key === key && field.kind === "image");
}

/** maten naast de tekst; middel is de standaard (geen data-size) */
const sizes = [
  { label: "Klein (25%)", icon: "mdi-size-s", size: "small" },
  { label: "Middel (40%)", icon: "mdi-size-m", size: null },
  { label: "Groot (60%)", icon: "mdi-size-l", size: "large" },
] as const;

const selectedAlign = () => editor.value?.getAttributes("field").align ?? null;
const selectedSize = () => editor.value?.getAttributes("field").size ?? null;

/** positie of maat van de gekozen afbeelding; de afbeelding blijft gekozen */
function setLayout(layout: { align?: "left" | "right" | null; size?: "small" | "large" | null }) {
  const current = editor.value;
  if (!current) return;
  // bijwerken vervangt de node, en dan is hij niet meer gekozen: daarna opnieuw kiezen
  const { from } = current.state.selection;
  current.chain().focus().updateAttributes("field", layout).setNodeSelection(from).run();
}

const actions = computed(() => {
  const current = editor.value;
  if (!current) return [];
  const chain = () => current.chain().focus();
  return [
    { label: "Vet", icon: "mdi-format-bold", active: () => current.isActive("bold"), run: () => chain().toggleBold().run() },
    { label: "Cursief", icon: "mdi-format-italic", active: () => current.isActive("italic"), run: () => chain().toggleItalic().run() },
    ...(headings
      ? [
          {
            // H1: binnen deze tekst is het de bovenste kop. Opgeslagen als h3, want op
            // de pagina's staat de tekst onder een titel (h1) en een kopje (h2)
            label: "Kop",
            icon: "mdi-format-header-1",
            active: () => current.isActive("heading", { level: 3 }),
            run: () => chain().toggleHeading({ level: 3 }).run(),
          },
        ]
      : []),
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

  /* een veld als {Naam}; de accolades staan niet in de html */
  .rich-text-field__chip {
    padding: 1px 4px;
    border-radius: 4px;
    background: var(--tt-tint);
    color: rgb(var(--v-theme-primary));
    font-weight: 600;
    white-space: nowrap;

    &::before {
      content: "{";
    }

    &::after {
      content: "}";
    }
  }

  /* een probleem: tekst in de gewone kleur (leesbaar op elk thema) met een golflijn in de foutkleur */
  .rich-text-field__chip--problem {
    color: rgb(var(--v-theme-on-surface));
    text-decoration: underline wavy rgb(var(--v-theme-error));
    text-underline-offset: 3px;
  }

  /* de afbeelding zoals in de mail: volle breedte, of links of rechts met de tekst ernaast */
  .rich-text-field__image {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 4px;
    cursor: pointer;

    &--left {
      float: left;
      width: 40%;
      margin: 0 16px 8px 0;
    }

    &--right {
      float: right;
      width: 40%;
      margin: 0 0 8px 16px;
    }

    /* maten naast de tekst, zoals in de mail */
    &--left.rich-text-field__image--small,
    &--right.rich-text-field__image--small {
      width: 25%;
    }

    &--left.rich-text-field__image--large,
    &--right.rich-text-field__image--large {
      width: 60%;
    }
  }

  /* een gekozen veld (klik erop, of pijltjes) */
  .rich-text-field.ProseMirror-selectednode {
    .rich-text-field__chip,
    .rich-text-field__image {
      outline: 2px solid rgb(var(--v-theme-primary));
    }
  }

  /* na een zwevende afbeelding: de editor groeit mee */
  &::after {
    content: "";
    display: block;
    clear: both;
  }
}

.rich-text__separator {
  width: 1px;
  margin: 4px 6px;
  background: var(--tt-border);
}

.rich-text__error {
  margin: 0;
  padding: 8px 16px;
  font-size: 0.85rem;
  color: rgb(var(--v-theme-warning));
  border-bottom: 1px solid var(--tt-border);
}

/* kopje in het menu met velden: in de themakleur, ook goed zichtbaar op donker */
.v-list-subheader.rich-text__group,
.v-list-item.rich-text__group--toggle {
  color: rgb(var(--v-theme-primary));
  font-weight: 700;
  opacity: 1;
}

/* een uitklapbaar kopje even laag als een gewoon kopje */
.v-list-item.rich-text__group--toggle {
  min-height: 36px;
  font-size: 0.875rem;
}

/* een lang menu (alles uitgeklapt) past op het scherm */
.rich-text__fields {
  max-height: 70vh;
  overflow-y: auto;
}

/* rechts in de werkbalk, los van de opmaakknoppen */
.rich-text__insert {
  margin-left: auto;
}
</style>

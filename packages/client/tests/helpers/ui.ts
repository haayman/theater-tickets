/**
 * Eenvoudige vervangers voor Vuetify-componenten in componenttests: een
 * tekstveld is een <input>, een knop een <button>, kaarten en rijen zijn <div>'s
 * die hun slots tonen. Zo testen we ons eigen gedrag, niet dat van Vuetify.
 */
import { defineComponent } from "vue";

export const Field = defineComponent({
  name: "VTextField",
  props: ["modelValue", "label", "rules", "type", "disabled", "errorMessages", "hint", "readonly", "prefix"],
  emits: ["update:modelValue", "blur"],
  template:
    '<label class="v-text-field">{{ label }}<input :value="modelValue" :type="type || \'text\'" :disabled="disabled" :readonly="readonly" @input="$emit(\'update:modelValue\', $event.target.value)"><span class="hint">{{ hint }}</span><span class="error">{{ errorMessages }}</span></label>',
});

export const Button = defineComponent({
  name: "VBtn",
  props: ["disabled", "loading", "type", "to", "color"],
  emits: ["click"],
  template: '<button :disabled="disabled" :type="type || \'button\'" @click="$emit(\'click\', $event)"><slot /></button>',
});

/** een <v-input> die zich bij het formulier aanmeldt; validate() geeft de meldingen */
interface RegisteredInput {
  validate: () => string[];
}

/**
 * <v-form>: toont de inhoud. validate() voert de regels uit van de <v-input>'s
 * erbinnen (zie Input); tekstvelden en andere stubs tellen niet mee.
 */
export const Form = defineComponent({
  name: "VForm",
  props: ["modelValue"],
  emits: ["update:modelValue", "submit"],
  provide() {
    return { stubForm: this };
  },
  data: () => ({ inputs: [] as RegisteredInput[] }),
  methods: {
    register(input: RegisteredInput) {
      this.inputs.push(input);
    },
    unregister(input: RegisteredInput) {
      this.inputs = this.inputs.filter((other) => other !== input);
    },
    validate() {
      const errors = this.inputs.flatMap((input) => input.validate());
      return Promise.resolve({ valid: errors.length === 0, errors });
    },
  },
  template: '<form @submit.prevent="$emit(\'submit\', $event)"><slot /></form>',
});

/** <v-input>: de inhoud, en na validate() de meldingen van de regels die niet kloppen */
export const Input = defineComponent({
  name: "VInput",
  props: ["modelValue", "rules"],
  inject: { stubForm: { default: null } },
  data: () => ({ errors: [] as string[] }),
  created() {
    (this.stubForm as { register: (input: RegisteredInput) => void } | null)?.register(this as unknown as RegisteredInput);
  },
  beforeUnmount() {
    (this.stubForm as { unregister: (input: RegisteredInput) => void } | null)?.unregister(this as unknown as RegisteredInput);
  },
  methods: {
    validate(): string[] {
      const rules = (this.rules ?? []) as ((value: unknown) => true | string)[];
      this.errors = rules.map((rule) => rule(this.modelValue)).filter((result): result is string => result !== true);
      return this.errors;
    },
  },
  template: '<div class="v-input"><slot /><span v-for="error in errors" class="error">{{ error }}</span></div>',
});

/** <v-checkbox>: met een array als v-model wordt `value` toegevoegd/verwijderd */
export const Checkbox = defineComponent({
  name: "VCheckbox",
  props: ["modelValue", "label", "rules", "value"],
  emits: ["update:modelValue"],
  computed: {
    aan(): boolean {
      return Array.isArray(this.modelValue) ? this.modelValue.includes(this.value) : !!this.modelValue;
    },
  },
  methods: {
    wissel(checked: boolean) {
      if (!Array.isArray(this.modelValue)) return this.$emit("update:modelValue", checked);
      const zonder = this.modelValue.filter((v: unknown) => v !== this.value);
      this.$emit("update:modelValue", checked ? [...zonder, this.value] : zonder);
    },
  },
  template:
    '<label class="v-checkbox"><input type="checkbox" :checked="aan" @change="wissel($event.target.checked)">{{ label }}</label>',
});

/** <v-radio-group> + <v-radio>: echte radioknoppen met dezelfde v-model */
export const RadioGroup = defineComponent({
  name: "VRadioGroup",
  props: ["modelValue", "rules"],
  emits: ["update:modelValue"],
  provide() {
    return { radioGroup: this };
  },
  template: '<div class="v-radio-group"><slot /></div>',
});

export const Radio = defineComponent({
  name: "VRadio",
  props: ["value", "disabled", "label"],
  inject: ["radioGroup"],
  template:
    '<input type="radio" class="v-radio" :value="value" :disabled="disabled" :checked="radioGroup.modelValue === value" @change="radioGroup.$emit(\'update:modelValue\', value)">',
});

/** <v-select>: een <select> met de items ({ title, value } of gewone waarden) */
export const Select = defineComponent({
  name: "VSelect",
  props: ["modelValue", "items", "label", "itemTitle", "itemValue"],
  emits: ["update:modelValue"],
  methods: {
    waarde(item: unknown) {
      return item && typeof item === "object" ? (item as { value: unknown }).value : item;
    },
    titel(item: unknown) {
      return item && typeof item === "object" ? (item as { title: unknown }).title : item;
    },
  },
  template:
    '<select class="v-select" @change="$emit(\'update:modelValue\', waarde(items[$event.target.selectedIndex]))"><option v-for="item in items" :selected="waarde(item) === modelValue">{{ titel(item) }}</option></select>',
});

/**
 * <v-data-table>: een tabel met per item een rij en per kolom de slot
 * `item.<key>` (of de waarde). Zoeken, sorteren en pagineren doet de stub
 * niet; dat is Vuetify-gedrag.
 */
export const DataTable = defineComponent({
  name: "VDataTable",
  props: ["headers", "items", "search"],
  emits: ["click:row"],
  template:
    '<table class="v-data-table"><thead><tr><th v-for="h in headers">{{ h.title }}</th></tr></thead><tbody><tr v-for="item in items" class="rij" @click="$emit(\'click:row\', $event, { item })"><td v-for="h in headers" :class="\'kolom-\' + h.key"><slot :name="\'item.\' + h.key" :item="item">{{ item[h.key] }}</slot></td></tr></tbody></table>',
});

/** <v-icon>: een klikbaar <i> met de icoonnaam als tekst (attributen zoals icon/title blijven staan) */
export const Icon = defineComponent({
  name: "VIcon",
  emits: ["click"],
  template: '<i class="v-icon" @click="$emit(\'click\', $event)"><slot /></i>',
});

/** <v-snackbar>: alleen zichtbaar als v-model waar is; de kleur staat in data-color */
export const Snackbar = defineComponent({
  name: "VSnackbar",
  props: ["modelValue", "color"],
  template: '<div v-if="modelValue" class="v-snackbar" :data-color="color"><slot /></div>',
});

export const Slot = defineComponent({
  template:
    '<div><slot /><slot name="prepend" /><slot name="title" /><slot name="text" /><slot name="actions" /><slot name="append" /></div>',
});

/** <v-alert>: titel (prop) en inhoud */
export const Alert = defineComponent({
  name: "VAlert",
  props: ["title", "type"],
  template: '<div class="v-alert"><strong v-if="title">{{ title }}</strong><slot /></div>',
});

/** <v-tooltip>: de activator (met lege props) en de tekst in een .tooltip */
export const Tooltip = defineComponent({
  name: "VTooltip",
  props: ["text", "location"],
  template: '<span><slot name="activator" :props="{}" /><span class="tooltip">{{ text }}</span></span>',
});

/** <v-menu>: de knop (activator) en de inhoud, altijd zichtbaar */
export const Menu = defineComponent({
  name: "VMenu",
  props: ["location"],
  template: '<span><slot name="activator" :props="{}" /><div class="menu"><slot /></div></span>',
});

/**
 * <v-infinite-scroll>: in de browser vraagt hij "laad meer" zodra het einde in
 * beeld komt. De nep vraagt het één keer bij het tonen en daarna bij een klik
 * op "Meer laden"; met done() geeft het component door of er meer is (ok),
 * alles binnen is (empty) of het misging (error). Toont dan de slots empty of
 * error, met de knop "Opnieuw" via de slot-props.
 */
export const InfiniteScroll = defineComponent({
  name: "VInfiniteScroll",
  emits: ["load"],
  data: () => ({ status: "ok" }),
  mounted() {
    this.loadMore();
  },
  methods: {
    loadMore() {
      this.status = "loading";
      this.$emit("load", { side: "end", done: (status: string) => (this.status = status) });
    },
  },
  template: `<div><slot />
    <slot v-if="status === 'empty'" name="empty" />
    <slot v-else-if="status === 'error'" name="error" :props="{ onClick: loadMore }" />
    <button v-else-if="status === 'ok'" class="load-more" @click="loadMore">Meer laden</button>
  </div>`,
});

/** <v-date-input>: een datumveld (jjjj-mm-dd) dat een Date (lokale middernacht) doorgeeft */
export const DateInput = defineComponent({
  name: "VDateInput",
  props: ["modelValue", "label", "hint"],
  emits: ["update:modelValue"],
  methods: {
    iso(date: Date | null) {
      if (!date) return "";
      const pad = (value: number) => String(value).padStart(2, "0");
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    },
    change(value: string) {
      const [year, month, day] = value.split("-").map(Number);
      this.$emit("update:modelValue", new Date(year!, month! - 1, day!));
    },
  },
  template:
    '<label class="v-date-input">{{ label }}<input type="date" :value="iso(modelValue)" @change="change($event.target.value)"><span class="hint">{{ hint }}</span></label>',
});

export const uiStubs = {
  VTextField: Field,
  VTextarea: Field,
  VBtn: Button,
  VAlert: Alert,
  VInput: Input,
  VCard: Slot,
  VCardActions: Slot,
  VCardTitle: Slot,
  VCardText: Slot,
  VContainer: Slot,
  VRow: Slot,
  VCol: Slot,
  VForm: Form,
  VCheckbox: Checkbox,
  VSwitch: Checkbox,
  VSelect: Select,
  VRadioGroup: RadioGroup,
  VRadio: Radio,
  Transition: false,
  VDialog: Slot,
  VSpacer: true,
  VDivider: true,
  VIcon: Icon,
  VDataTable: DataTable,
  VProgressLinear: true,
  VTable: Slot,
  VApp: Slot,
  VMain: Slot,
  VAppBar: Slot,
  VAppBarNavIcon: Button,
  VNavigationDrawer: Slot,
  VList: Slot,
  VListItem: Button,
  VListItemTitle: Slot,
  VListSubheader: Slot,
  VSnackbar: Snackbar,
  VChip: Slot,
  VTooltip: Tooltip,
  VMenu: Menu,
  VInfiniteScroll: InfiniteScroll,
  VDateInput: DateInput,
};

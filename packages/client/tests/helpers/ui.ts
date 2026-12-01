/**
 * Eenvoudige vervangers voor Vuetify-componenten in componenttests: een
 * tekstveld is een <input>, een knop een <button>, kaarten en rijen zijn <div>'s
 * die hun slots tonen. Zo testen we ons eigen gedrag, niet dat van Vuetify.
 */
import { defineComponent } from "vue";

export const Field = defineComponent({
  name: "VTextField",
  props: ["modelValue", "label", "rules", "type", "disabled", "errorMessages", "hint", "readonly"],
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

/** <v-form>: toont de inhoud en is altijd geldig (validate) */
export const Form = defineComponent({
  name: "VForm",
  props: ["modelValue"],
  emits: ["update:modelValue", "submit"],
  methods: {
    validate() {
      return Promise.resolve({ valid: true, errors: [] });
    },
  },
  template: '<form @submit.prevent="$emit(\'submit\', $event)"><slot /></form>',
});

export const Checkbox = defineComponent({
  name: "VCheckbox",
  props: ["modelValue", "label", "rules"],
  emits: ["update:modelValue"],
  template:
    '<label class="v-checkbox"><input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)">{{ label }}</label>',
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

export const Slot = defineComponent({
  inheritAttrs: false,
  template:
    '<div><slot /><slot name="prepend" /><slot name="title" /><slot name="text" /><slot name="actions" /><slot name="append" /></div>',
});

export const uiStubs = {
  VTextField: Field,
  VTextarea: Field,
  VBtn: Button,
  VAlert: Slot,
  VCard: Slot,
  VCardActions: Slot,
  VCardTitle: Slot,
  VCardText: Slot,
  VContainer: Slot,
  VRow: Slot,
  VCol: Slot,
  VForm: Form,
  VCheckbox: Checkbox,
  VRadioGroup: RadioGroup,
  VRadio: Radio,
  Transition: false,
  VDialog: Slot,
  VSpacer: true,
  VDivider: true,
  VIcon: true,
  VProgressLinear: true,
  VTable: Slot,
};

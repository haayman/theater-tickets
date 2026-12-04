import type { InjectionKey, Ref } from "vue";

/** een gegeven dat de server per ontvanger invult, bv. de naam (zie de mail) */
export type EditorField = {
  key: string;
  label: string;
  /** kopje in het menu; velden van één groep staan bij elkaar */
  group?: string;
  /** image: in de editor de afbeelding zelf, te positioneren */
  kind?: "image";
  /** bij kind image: de afbeelding die de editor toont */
  image?: string;
  /** bij kind image: waarom er geen afbeelding is; invoegen geeft dan deze melding */
  error?: string;
};

/** de velden van de editor, voor de weergave van een veld in de tekst (RichTextField) */
export const EDITOR_FIELDS: InjectionKey<Ref<EditorField[]>> = Symbol("editorFields");

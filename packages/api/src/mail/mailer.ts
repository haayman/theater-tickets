import config from "config";
import EmailTemplates from "email-templates";
import path from "node:path";
import { mailTheme } from "./theme.js";

/** een kant-en-klare mail, zoals hij op de mailqueue gaat */
export interface MailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  bcc?: string;
}

/** mail opmaken met een ejs-template (versturen gebeurt via de mailqueue) */
export class Mailer {
  private from: string;
  private to: string;
  private template: string;
  private subject: string;

  constructor() {
    this.setFrom(config.get("email.afzender_email"), config.get("email.afzender"));
  }

  setSubject(subject: string) {
    const prefix = config.get<string>("email.subject_prefix");
    this.subject = prefix ? `${prefix} ${subject}` : subject;
    return this;
  }

  setTo(email: string, naam?: string) {
    this.to = this.getRecipient(email, naam, true);
    return this;
  }

  setFrom(email: string, name?: string) {
    this.from = this.getRecipient(email, name, false);
    return this;
  }

  setTemplate(templateName: string) {
    this.template = templateName;
    return this;
  }

  private initTemplate() {
    // de laatste email_root is de basis met index.ejs; findTemplate zoekt in alle roots
    const roots = config.get<string[]>("email_roots");
    const emailRoot = roots?.length
      ? roots[roots.length - 1]
      : path.resolve(import.meta.dirname, "../../emails");

    return new EmailTemplates({
      views: { root: emailRoot, options: { extension: "ejs" } },
      // na het samenvoegen van de templates: de css uit het <style>-blok ook als style-attributen
      // (Gmail en Outlook negeren delen van het blok); het blok blijft voor mobiel en afdrukken
      juice: true,
      juiceResources: { applyStyleTags: true, removeStyleTags: false, preserveImportant: true, webResources: { images: false } },
    });
  }

  /** render de template; het thema van de organisatie (css/theme.css) gaat altijd mee */
  render(params: object): Promise<string> {
    return this.initTemplate().render(this.template, { theme: mailTheme(), ...params });
  }

  /** render de template en geef de complete mail terug */
  async compose(params: object): Promise<MailMessage> {
    return {
      from: this.from,
      to: this.to,
      subject: this.subject,
      // het onderwerp ook als <title> (partials/head)
      html: await this.render({ subject: this.subject, ...params }),
      bcc: config.has("email.bcc") ? config.get<string>("email.bcc") : undefined,
    };
  }

  /** "Naam" <email>; email.alwaysTo (test/acceptatie) overschrijft de ontvanger */
  getRecipient(email: string, naam?: string, override = true) {
    if (override && config.has("email.alwaysTo")) {
      email = config.get("email.alwaysTo");
    }
    return naam ? `"${naam}" <${email}>` : email;
  }
}

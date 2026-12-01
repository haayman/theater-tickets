import { type Transporter, createTransport } from "nodemailer";
import config from "config";
import EmailTemplates from "email-templates";
import path from "node:path";
import winston from "winston";

/** mail opmaken met een ejs-template en versturen via nodemailer */
export class Mailer {
  private transporter: Transporter;
  private from: string;
  private to: string;
  private template: string;
  private subject: string;

  constructor(params = {}) {
    this.transporter = createTransport({ ...config.get<object>("mail_transport"), ...params });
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
    });
  }

  async send(params: object) {
    const html = await this.initTemplate().render(this.template, params);
    const options = {
      from: this.from,
      to: this.to,
      subject: this.subject,
      html,
      bcc: config.has("email.bcc") ? config.get<string>("email.bcc") : undefined,
    };

    const result = await this.transporter.sendMail(options);

    if (process.env.NODE_ENV === "development") {
      winston.info(`📧 Email sent: ${this.subject}`);
      winston.info(`   To: ${this.to}`);
      winston.info(`   Template: ${this.template}`);
      if (result.messageId) {
        winston.info(`   Message ID: ${result.messageId}`);
      }
    }
    return result;
  }

  render(params: object) {
    return this.initTemplate().render(this.template, params);
  }

  /** "Naam" <email>; email.alwaysTo (test/acceptatie) overschrijft de ontvanger */
  getRecipient(email: string, naam?: string, override = true) {
    if (override && config.has("email.alwaysTo")) {
      email = config.get("email.alwaysTo");
    }
    return naam ? `"${naam}" <${email}>` : email;
  }
}

import crypto from "node:crypto";
import zxcvbn from "zxcvbn";

/** minimale zxcvbn-score (0-4) van een wachtwoord; de frontend eist dit ook bij instellen */
export const MIN_PASSWORD_SCORE = 3;

/**
 * Willekeurig wachtwoord dat niemand kent, voor een nieuwe gebruiker tot die er
 * zelf een instelt. 24 willekeurige bytes zijn ruim sterk genoeg; de controle
 * maakt dat ook expliciet.
 */
export function generatePassword(): string {
  for (;;) {
    const password = crypto.randomBytes(24).toString("base64url");
    if (zxcvbn(password).score >= MIN_PASSWORD_SCORE) return password;
  }
}

/** voldoet het wachtwoord aan de minimale sterkte; userInputs: naam, e-mail e.d. tellen als makkelijk te raden */
export function isStrongPassword(password: string, userInputs: string[] = []): boolean {
  return zxcvbn(password, userInputs).score >= MIN_PASSWORD_SCORE;
}

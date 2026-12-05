import zxcvbn from "zxcvbn";
import { generatePassword, MIN_PASSWORD_SCORE } from "../src/helpers/password.js";

describe("gegenereerd wachtwoord (voor een nieuwe gebruiker)", () => {
  it("voldoet aan de minimale sterkte die ook de pagina 'wachtwoord instellen' eist", () => {
    // een paar keer: het is toeval, elke uitkomst moet voldoen
    for (let poging = 0; poging < 20; poging++) {
      expect(zxcvbn(generatePassword()).score).toBeGreaterThanOrEqual(MIN_PASSWORD_SCORE);
    }
  });

  it("is elke keer anders", () => {
    expect(generatePassword()).not.toBe(generatePassword());
  });
});

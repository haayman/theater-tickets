import nodemailerMock from "nodemailer-mock";
import type { TestApp } from "../testApp.js";
import { resetMollie } from "../mollie/MockMollieClient.js";

export async function beforeAllReserveringen(app: TestApp) {
  await app.em.getConnection().execute("delete from voorstellingen");
}

export async function beforeEachReserveringen(app: TestApp) {
  const connection = app.em.getConnection();
  // eerst de tickets: bij ON DELETE CASCADE vuren de MySQL-triggers niet,
  // en dan zouden de tellers in uitvoeringen (gereserveerd, vrije_plaatsen) blijven staan
  await connection.execute("delete from tickets");
  await connection.execute("delete from reserveringen");
  nodemailerMock.mock.reset();
  resetMollie();
  app.queues.reset();
}

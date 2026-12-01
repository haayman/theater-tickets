import nock from "nock";
import "../mollie/mollie-nock";
import nodemailerMock from "nodemailer-mock";
import { TestApp } from "../../testApp";

jest.mock("nodemailer");

export async function beforeAllReserveringen(t: TestApp) {
  await t.em.getConnection().execute("delete from voorstellingen");
}

export async function beforeEachReserveringen(t: TestApp) {
  const connection = t.em.getConnection();
  // eerst de tickets: bij ON DELETE CASCADE vuren de MySQL-triggers niet,
  // en dan zouden de tellers in uitvoeringen (gereserveerd, vrije_plaatsen) blijven staan
  await connection.execute("delete from tickets");
  await connection.execute("delete from reserveringen");
  nodemailerMock.mock.reset();
  t.queues.reset();
  nock.abortPendingRequests();
  // ongebruikte interceptors (bv. een mockPayment zonder betaling) niet laten doorlekken naar de volgende test
  nock.cleanAll();
}

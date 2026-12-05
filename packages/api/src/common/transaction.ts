import type { EntityManager } from "@mikro-orm/core";
import winston from "winston";

export type AfterCommit = (fn: () => Promise<unknown> | unknown) => void;

/**
 * Voer `work` uit in een transactie op een eigen fork. Bijwerkingen die niet
 * terug te draaien zijn (mails, jobs op een queue) geef je op met `afterCommit`:
 * die draaien pas als de transactie is gecommit, en niet bij een rollback.
 * Wat de callbacks daarna nog wijzigen (bv. een logregel "mail verzonden")
 * wordt aansluitend opgeslagen.
 */
export async function inTransaction<T>(
  em: EntityManager,
  work: (em: EntityManager, afterCommit: AfterCommit) => Promise<T>,
): Promise<T> {
  const fork = em.fork();
  const callbacks: (() => Promise<unknown> | unknown)[] = [];

  await fork.begin();
  let result: T;
  try {
    result = await work(fork, (fn) => callbacks.push(fn));
    await fork.commit();
  } catch (e) {
    await fork.rollback();
    throw e;
  }

  for (const fn of callbacks) {
    await fn();
  }
  if (callbacks.length) {
    try {
      await fork.flush();
    } catch (e) {
      // de transactie zelf is gelukt; alleen de nazorg (logregels) niet
      winston.error(e);
    }
  }
  return result;
}

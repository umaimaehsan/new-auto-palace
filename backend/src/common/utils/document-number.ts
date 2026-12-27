import { EntityManager } from 'typeorm';
import { todayInShop } from './money';

/**
 * Returns the next number like "PUR-2026-0001".
 * It is ONE atomic SQL statement (insert, or add 1 if the row exists), so two users saving at the same
 * moment can never get the same number. Run it inside the same transaction as the record you save.
 */
export async function nextDocumentNumber(em: EntityManager, prefix: string): Promise<string> {
  const key = `${prefix}-${todayInShop().slice(0, 4)}`;
  const rows = await em.query(
    `INSERT INTO document_sequences (sequence_key, last_value) VALUES ($1, 1)
     ON CONFLICT (sequence_key) DO UPDATE SET last_value = document_sequences.last_value + 1
     RETURNING last_value`,
    [key],
  );
  return `${key}-${String(rows[0].last_value).padStart(4, '0')}`;
}

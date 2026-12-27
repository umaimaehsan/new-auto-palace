import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One counter per document type and year, e.g. key "PUR-2026" -> last number used.
 * Later modules (sales invoices, returns) reuse the same table with their own prefix.
 */
@Entity('document_sequences')
export class DocumentSequence {
  @PrimaryColumn({ name: 'sequence_key', type: 'varchar', length: 30 }) sequenceKey: string;
  @Column({ name: 'last_value', type: 'int', default: 0 }) lastValue: number;
}

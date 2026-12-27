import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// One row per bulk import. Shown in "Recent Import History".
@Entity('import_batches')
export class ImportBatch {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'file_name', type: 'varchar', length: 160 }) fileName: string;
  @Column({ name: 'total_rows', type: 'int' }) totalRows: number;
  @Column({ type: 'int' }) imported: number;
  @Column({ type: 'int' }) skipped: number;
  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId: string | null;
  @Column({ type: 'varchar', length: 60, nullable: true }) username: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

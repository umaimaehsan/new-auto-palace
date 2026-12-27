import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Category, Manufacturer, Origin, Unit, VehicleModel } from '../catalog/catalog.entities';
import { numeric } from '../common/utils/numeric';

export const QUALITIES = ['Genuine', 'OEM', 'Aftermarket'];

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar', length: 160 }) name: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 }) sku: string;

  @ManyToOne(() => Category, { nullable: false }) @JoinColumn({ name: 'category_id' }) category: Category;
  @Column({ name: 'category_id', type: 'uuid' }) categoryId: string;

  @ManyToOne(() => Manufacturer, { nullable: true }) @JoinColumn({ name: 'manufacturer_id' }) manufacturer: Manufacturer | null;
  @Column({ name: 'manufacturer_id', type: 'uuid', nullable: true }) manufacturerId: string | null;

  @ManyToOne(() => Origin, { nullable: true }) @JoinColumn({ name: 'origin_id' }) origin: Origin | null;
  @Column({ name: 'origin_id', type: 'uuid', nullable: true }) originId: string | null;

  @ManyToOne(() => Unit, { nullable: false }) @JoinColumn({ name: 'unit_id' }) unit: Unit;
  @Column({ name: 'unit_id', type: 'uuid' }) unitId: string;

  @Column({ type: 'varchar', length: 12, default: 'Aftermarket' }) quality: string;
  @Column({ type: 'text', nullable: true }) description: string | null;

  @Column({ name: 'sale_price', type: 'decimal', precision: 12, scale: 2, transformer: numeric }) salePrice: number;
  @Column({ name: 'wholesale_price', type: 'decimal', precision: 12, scale: 2, nullable: true, transformer: numeric }) wholesalePrice: number | null;
  // Purchase cost. Hidden from users without the cost.view permission (SRS BR-10).
  @Column({ name: 'cost_price', type: 'decimal', precision: 12, scale: 2, default: 0, transformer: numeric }) costPrice: number;

  @Column({ name: 'minimum_stock', type: 'decimal', precision: 12, scale: 3, default: 0, transformer: numeric }) minimumStock: number;
  @Column({ name: 'rack_location', type: 'varchar', length: 60, nullable: true }) rackLocation: string | null;

  // Current quantity. Changed ONLY by StockService (every change has a stock_movements row).
  @Column({ name: 'current_stock', type: 'decimal', precision: 12, scale: 3, default: 0, transformer: numeric }) currentStock: number;

  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;

  @OneToMany(() => ProductBarcode, (b) => b.product) barcodes: ProductBarcode[];
  @OneToMany(() => ProductPartNumber, (p) => p.product) partNumbers: ProductPartNumber[];
  @OneToMany(() => ProductCompatibility, (c) => c.product) compatibilities: ProductCompatibility[];

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

@Entity('product_barcodes')
export class ProductBarcode {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Product, (p) => p.barcodes, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;

  @Column({ type: 'varchar', length: 64, unique: true }) barcode: string;
  @Column({ name: 'is_primary', type: 'boolean', default: false }) isPrimary: boolean;
}

@Entity('product_part_numbers')
export class ProductPartNumber {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Product, (p) => p.partNumbers, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;

  @Index()
  @Column({ name: 'part_number', type: 'varchar', length: 60 }) partNumber: string;
  // OEM | Internal | Alternate (cross-reference)
  @Column({ name: 'number_type', type: 'varchar', length: 20, default: 'OEM' }) numberType: string;
}

@Entity('product_compatibilities')
export class ProductCompatibility {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Product, (p) => p.compatibilities, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;

  @ManyToOne(() => VehicleModel, { nullable: false }) @JoinColumn({ name: 'vehicle_model_id' }) vehicleModel: VehicleModel;
  @Column({ name: 'vehicle_model_id', type: 'uuid' }) vehicleModelId: string;

  @Column({ name: 'year_from', type: 'smallint', nullable: true }) yearFrom: number | null;
  @Column({ name: 'year_to', type: 'smallint', nullable: true }) yearTo: number | null;
  @Column({ type: 'varchar', length: 60, nullable: true }) engine: string | null;
  @Column({ type: 'varchar', length: 60, nullable: true }) variant: string | null;
}

export const PRODUCT_ENTITIES = [Product, ProductBarcode, ProductPartNumber, ProductCompatibility];

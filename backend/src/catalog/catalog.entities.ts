import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';

// Small "lookup" tables used by products (Step-3 database design, section 6).

@Entity('product_categories')
export class Category {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 80, unique: true }) name: string;
  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;
}

@Entity('manufacturers')
export class Manufacturer {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 80, unique: true }) name: string;
  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;
}

@Entity('origins')
export class Origin {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'country_name', type: 'varchar', length: 60, unique: true }) countryName: string;
}

@Entity('units')
export class Unit {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 40, unique: true }) name: string;
  @Column({ type: 'varchar', length: 12 }) abbreviation: string;
}

@Entity('vehicle_brands')
export class VehicleBrand {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 60, unique: true }) name: string;
  @OneToMany(() => VehicleModel, (m) => m.brand) models: VehicleModel[];
}

@Entity('vehicle_models')
export class VehicleModel {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 60 }) name: string;

  @ManyToOne(() => VehicleBrand, (b) => b.models, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_brand_id' })
  brand: VehicleBrand;

  @Column({ name: 'vehicle_brand_id', type: 'uuid' }) vehicleBrandId: string;
}

export const CATALOG_ENTITIES = [Category, Manufacturer, Origin, Unit, VehicleBrand, VehicleModel];

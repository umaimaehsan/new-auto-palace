import { ConflictException, Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category, Manufacturer, Origin, Unit, VehicleBrand, VehicleModel } from './catalog.entities';
import { AuditService } from '../audit/audit.service';
import { RequestActor } from '../common/interfaces/authenticated-user';

// Starting data so the dropdowns are not empty. Owner can add more from the screens.
const UNITS = [['Piece', 'pcs'], ['Pair', 'pair'], ['Set', 'set'], ['Box', 'box'], ['Litre', 'ltr'], ['Kg', 'kg']];
const ORIGINS = ['Japan', 'Pakistan', 'Korea', 'China', 'Germany', 'India', 'Thailand', 'Taiwan', 'Malaysia', 'USA'];
const CATEGORIES = ['Brakes & Friction', 'Engine & Ignition', 'Filters', 'Suspension', 'Electrical', 'Transmission & Clutch', 'Oils & Lubricants', 'Cooling', 'Body & Lights'];
const VEHICLES: Record<string, string[]> = {
  Toyota: ['Corolla', 'Hilux', 'Yaris', 'Vitz', 'Prado', 'Premio'],
  Honda: ['Civic', 'City', 'BR-V', 'Vezel'],
  Suzuki: ['Cultus', 'Alto', 'WagonR', 'Swift', 'Bolan'],
  Kia: ['Sportage', 'Picanto'],
  Hyundai: ['Tucson', 'Elantra'],
};

@Injectable()
export class CatalogService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Category) private categories: Repository<Category>,
    @InjectRepository(Manufacturer) private manufacturers: Repository<Manufacturer>,
    @InjectRepository(Origin) private origins: Repository<Origin>,
    @InjectRepository(Unit) private units: Repository<Unit>,
    @InjectRepository(VehicleBrand) private brands: Repository<VehicleBrand>,
    @InjectRepository(VehicleModel) private models: Repository<VehicleModel>,
    private audit: AuditService,
  ) {}

  // Runs on every start; only inserts what is missing.
  async onApplicationBootstrap() {
    for (const [name, abbreviation] of UNITS) {
      if (!(await this.units.exists({ where: { name } }))) await this.units.save({ name, abbreviation });
    }
    for (const countryName of ORIGINS) {
      if (!(await this.origins.exists({ where: { countryName } }))) await this.origins.save({ countryName });
    }
    if ((await this.categories.count()) === 0) {
      for (const name of CATEGORIES) await this.categories.save({ name });
    }
    if ((await this.brands.count()) === 0) {
      for (const [brandName, modelNames] of Object.entries(VEHICLES)) {
        const brand = await this.brands.save({ name: brandName });
        for (const name of modelNames) await this.models.save({ name, vehicleBrandId: brand.id });
      }
    }
  }

  // One call gives the product screens everything for their dropdowns.
  async getAll() {
    const [categories, manufacturers, origins, units, vehicleBrands] = await Promise.all([
      this.categories.find({ where: { isActive: true }, order: { name: 'ASC' } }),
      this.manufacturers.find({ where: { isActive: true }, order: { name: 'ASC' } }),
      this.origins.find({ order: { countryName: 'ASC' } }),
      this.units.find({ order: { name: 'ASC' } }),
      this.brands.find({ relations: { models: true }, order: { name: 'ASC' } }),
    ]);
    vehicleBrands.forEach((b) => b.models.sort((a, c) => a.name.localeCompare(c.name)));
    return { categories, manufacturers, origins, units, vehicleBrands };
  }

  createCategory(name: string, actor: RequestActor) {
    return this.createNamed(this.categories, 'category', name, actor);
  }

  createManufacturer(name: string, actor: RequestActor) {
    return this.createNamed(this.manufacturers, 'manufacturer', name, actor);
  }

  createBrand(name: string, actor: RequestActor) {
    return this.createNamed(this.brands, 'vehicle_brand', name, actor);
  }

  async createModel(vehicleBrandId: string, name: string, actor: RequestActor) {
    if (!(await this.brands.exists({ where: { id: vehicleBrandId } }))) throw new NotFoundException('Vehicle brand not found.');
    if (await this.models.exists({ where: { vehicleBrandId, name } })) throw new ConflictException(`Model "${name}" already exists for this brand.`);
    const saved = await this.models.save({ vehicleBrandId, name });
    await this.audit.log({ actor, action: 'CREATE', entityType: 'vehicle_model', entityId: saved.id, entityLabel: name });
    return saved;
  }

  // Shared by category / manufacturer / brand: same name twice is not allowed.
  private async createNamed(repo: Repository<any>, entityType: string, name: string, actor: RequestActor) {
    if (await repo.exists({ where: { name } })) throw new ConflictException(`"${name}" already exists.`);
    const saved = await repo.save({ name });
    await this.audit.log({ actor, action: 'CREATE', entityType, entityId: saved.id, entityLabel: name });
    return saved;
  }
}

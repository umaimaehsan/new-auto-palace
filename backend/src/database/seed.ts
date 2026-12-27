/**
 * Demo data seeder (idempotent):  npm run seed
 * Creates the 4 demo accounts documented in the README. Passwords come from SEED_DEFAULT_PASSWORD.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { RbacBootstrapService } from '../rbac/rbac-bootstrap.service';
import { User } from '../users/user.entity';
import { Role } from '../rbac/role.entity';
import { ProductsService } from '../products/products.service';
import { Product } from '../products/product.entities';
import { Category, Manufacturer, Origin, Unit, VehicleModel } from '../catalog/catalog.entities';
import { ALL_PERMISSION_CODES } from '../common/constants/permissions';
import { SuppliersService } from '../suppliers/suppliers.service';
import { PurchasesService } from '../purchases/purchases.service';
import { Supplier } from '../suppliers/supplier.entities';
import { CustomersService } from '../customers/customers.service';
import { Customer } from '../customers/customer.entities';
import { normalizePhone } from '../customers/customers.dto';

const DEMO_USERS = [
  { username: 'malik.wajahat', fullName: 'Malik Wajahat', role: 'owner', phone: '+92 300 8492123', email: 'malik@newautopalace.pk', employeeCode: 'EMP-001', workstation: 'back-office' },
  { username: 'hamza.mgr', fullName: 'Hamza Tariq', role: 'manager', phone: '+92 321 4455667', email: 'hamza@newautopalace.pk', employeeCode: 'EMP-002', workstation: 'back-office' },
  { username: 'bilal.pos01', fullName: 'Muhammad Bilal', role: 'cashier', phone: '+92 301 9876543', email: null, employeeCode: 'EMP-004', workstation: 'till-1' },
  { username: 'usman.inv', fullName: 'Usman Ali', role: 'inventory', phone: '+92 345 5566778', email: null, employeeCode: 'EMP-005', workstation: 'warehouse' },
];

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  await app.get(RbacBootstrapService).sync();
  const ds = app.get(DataSource);
  const password = process.env.SEED_DEFAULT_PASSWORD ?? 'ChangeMe@123';
  const hash = await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS ?? 10));

  for (const d of DEMO_USERS) {
    const exists = await ds.getRepository(User).exists({ where: { username: d.username }, withDeleted: true });
    if (exists) { console.log(`= ${d.username} already exists`); continue; }
    const role = await ds.getRepository(Role).findOneByOrFail({ name: d.role });
    await ds.getRepository(User).save(
      ds.getRepository(User).create({
        username: d.username, fullName: d.fullName, email: d.email, phone: d.phone, employeeCode: d.employeeCode,
        assignedWorkstation: d.workstation, roleId: role.id, passwordHash: hash, mustChangePassword: false,
      }),
    );
    console.log(`+ created ${d.username} (${d.role})`);
  }
  await seedProducts(ds, app.get(ProductsService));
  await seedSuppliers(ds, app.get(SuppliersService), app.get(PurchasesService));
  await seedCustomers(ds, app.get(CustomersService));
  console.log(`\nDemo password for all accounts: ${password}`);
  await app.close();
}
main().catch((e) => { console.error(e); process.exit(1); });

// Sample spare parts so the screens are not empty. Skipped if products already exist.
const SAMPLE_PRODUCTS = [
  { name: 'Akebono Front Ceramic Brake Pads', sku: 'BRK-TY-001', cat: 'Brakes & Friction', man: 'Akebono', origin: 'Japan', quality: 'Genuine', unit: 'Set', sale: 8500, whole: 7400, cost: 6200, min: 15, rack: 'A-14', stock: 42, oem: '04465-02220', barcode: '8901234567890', fits: ['Toyota Corolla'] },
  { name: 'Denso Iridium Spark Plugs (Set of 4)', sku: 'IGN-DN-402', cat: 'Engine & Ignition', man: 'Denso', origin: 'Japan', quality: 'OEM', unit: 'Set', sale: 7400, whole: 6500, cost: 5200, min: 15, rack: 'B-03', stock: 8, oem: 'IK20TT-4702', barcode: '8901234567891', fits: ['Honda Civic', 'Honda City'] },
  { name: 'Guard Engine Oil Filter Element', sku: 'FLT-GD-109', cat: 'Filters', man: 'Guard', origin: 'Pakistan', quality: 'OEM', unit: 'Piece', sale: 620, whole: 540, cost: 410, min: 30, rack: 'C-01', stock: 165, oem: '15400-RTA-003', barcode: '8901234567892', fits: ['Honda Civic', 'Honda City'] },
  { name: 'Exedy Clutch Plate & Pressure Plate Kit', sku: 'CLU-EX-883', cat: 'Transmission & Clutch', man: 'Exedy', origin: 'Japan', quality: 'Genuine', unit: 'Set', sale: 24500, whole: 21800, cost: 18000, min: 5, rack: 'D-12', stock: 0, oem: 'TYD-035U', barcode: '8901234567893', fits: ['Suzuki Cultus'] },
  { name: '555 Japan Front Lower Ball Joint (Pair)', sku: 'SUS-555-201', cat: 'Suspension', man: '555 Japan', origin: 'Japan', quality: 'Genuine', unit: 'Pair', sale: 4800, whole: 4200, cost: 3300, min: 6, rack: 'A-08', stock: 14, oem: 'SB-3642', barcode: '8901234567894', fits: ['Toyota Hilux'] },
  { name: 'Bosch Cabin Air Filter Carbon', sku: 'FLT-BS-334', cat: 'Filters', man: 'Bosch', origin: 'Korea', quality: 'OEM', unit: 'Piece', sale: 2100, whole: 1850, cost: 1400, min: 10, rack: 'C-09', stock: 4, oem: '0986AF5093', barcode: '8901234567895', fits: ['Kia Sportage', 'Hyundai Tucson'] },
  { name: 'Koyo Front Wheel Hub Bearing', sku: 'BRG-KY-512', cat: 'Suspension', man: 'Koyo', origin: 'Japan', quality: 'Aftermarket', unit: 'Piece', sale: 6900, whole: 6100, cost: 4800, min: 8, rack: 'B-19', stock: 28, oem: 'DAC3873W-2CS', barcode: '8901234567896', fits: ['Suzuki Alto'] },
  { name: 'Mobil Super 2000 5W-30 (4L Can)', sku: 'OIL-MB-430', cat: 'Oils & Lubricants', man: 'Mobil', origin: 'USA', quality: 'Genuine', unit: 'Piece', sale: 5600, whole: 5100, cost: 4300, min: 20, rack: 'WH-A', stock: 60, oem: 'MO-2000-4L', barcode: '8901234567897', fits: [] },
];

async function seedProducts(ds: DataSource, products: ProductsService) {
  if ((await ds.getRepository(Product).count()) > 0) { console.log('= sample products already exist'); return; }
  const owner = await ds.getRepository(User).findOneByOrFail({ username: 'malik.wajahat' });
  const actor = { id: owner.id, username: owner.username, roleName: 'owner', ip: null, workstation: 'seed' };
  const user: any = { id: owner.id, permissions: ALL_PERMISSION_CODES };
  const byName = async (entity: any, field: string, value: string) => {
    const row: any = await ds.getRepository(entity).findOneBy({ [field]: value });
    return row?.id as string;
  };

  for (const p of SAMPLE_PRODUCTS) {
    let manufacturerId = await byName(Manufacturer, 'name', p.man);
    if (!manufacturerId) manufacturerId = (await ds.getRepository(Manufacturer).save({ name: p.man })).id;
    const compatibilities = [];
    for (const f of p.fits) {
      const [brand, model] = f.split(' ');
      const m = await ds.getRepository(VehicleModel).createQueryBuilder('m').innerJoin('m.brand', 'b').where('b.name = :brand AND m.name = :model', { brand, model }).getOne();
      if (m) compatibilities.push({ vehicleModelId: m.id });
    }
    await products.create(
      {
        name: p.name, sku: p.sku, categoryId: await byName(Category, 'name', p.cat), manufacturerId, originId: await byName(Origin, 'countryName', p.origin),
        unitId: await byName(Unit, 'name', p.unit), quality: p.quality, salePrice: p.sale, wholesalePrice: p.whole, costPrice: p.cost,
        minimumStock: p.min, rackLocation: p.rack, openingStock: p.stock, barcodes: [p.barcode], partNumbers: [{ partNumber: p.oem, numberType: 'OEM' }], compatibilities,
      },
      actor, user,
    );
    console.log(`+ product ${p.sku}`);
  }
}

// ---------------------------------------------------------------- Module 3: suppliers, purchases, payments
// Demo suppliers with posted purchases and payments, made through the real services (so stock, cost and
// ledger rows are created by the same rules the screens use). Skipped if suppliers already exist.
const SAMPLE_SUPPLIERS = [
  { name: 'Plaza Auto Parts Karachi', contactPerson: 'Haji Muhammad Farooq', phone: '0321-8245670', city: 'Karachi', address: 'Shop 12-14, Plaza Auto Market, M.A. Jinnah Road', openingBalance: 120000 },
  { name: 'Akebono Friction Pak Ltd', contactPerson: 'Tariq Mahmood', phone: '0300-4128890', city: 'Lahore', address: 'Badami Bagh Auto Market', openingBalance: 0 },
  { name: 'Denso OEM Imports Lahore', contactPerson: 'Sheikh Imran', phone: '0333-4567812', city: 'Lahore', address: 'Montgomery Road', openingBalance: 50000 },
  { name: 'Al-Madina Japanese Spares', contactPerson: 'Farhan Khan', phone: '0345-9871234', city: 'Karachi', address: 'Shershah Auto Hub', openingBalance: 0 },
  { name: 'Guard Filters Pakistan Ltd', contactPerson: 'Malik Usman', phone: '0302-8877665', city: 'Lahore', address: 'Badami Bagh Auto Market', openingBalance: 25000 },
];

// supplier index, invoice, days ago, [sku, qty, unit cost], extras
const SAMPLE_PURCHASES = [
  { s: 0, invoice: 'KHI-99321', ago: 20, items: [['CLU-EX-883', 10, 18200], ['SUS-555-201', 20, 3350]], freight: 1500, paid: 100000, method: 'BANK' },
  { s: 1, invoice: 'AKB-PK-4421', ago: 12, items: [['BRK-TY-001', 30, 6300]], paid: 189000, method: 'BANK' },
  { s: 2, invoice: 'DNS-LHR-9102', ago: 7, items: [['IGN-DN-402', 40, 5300]], discount: 3000, paid: 0 },
  { s: 4, invoice: 'GRD-PAK-1149', ago: 3, items: [['FLT-GD-109', 200, 420], ['FLT-BS-334', 40, 1450]], paid: 50000, method: 'CASH' },
  { s: 3, invoice: 'ALM-KHI-320', ago: 1, items: [['BRG-KY-512', 20, 4900], ['OIL-MB-430', 24, 4350]], paid: 0 },
];

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

async function seedSuppliers(ds: DataSource, suppliers: SuppliersService, purchases: PurchasesService) {
  if ((await ds.getRepository(Supplier).count()) > 0) { console.log('= demo suppliers already exist'); return; }
  const owner = await ds.getRepository(User).findOneByOrFail({ username: 'malik.wajahat' });
  const actor = { id: owner.id, username: owner.username, roleName: 'owner', ip: null, workstation: 'seed' };

  const created: { id: string }[] = [];
  for (const s of SAMPLE_SUPPLIERS) {
    created.push(await suppliers.create(s, actor));
    console.log(`+ supplier ${s.name}`);
  }

  const posted: { id: string }[] = [];
  for (const p of SAMPLE_PURCHASES) {
    const items = [];
    for (const [sku, quantity, unitCost] of p.items as [string, number, number][]) {
      const product = await ds.getRepository(Product).findOne({ where: { sku } });
      if (product) items.push({ productId: product.id, quantity, unitCost });
    }
    if (!items.length) continue;
    const draft = await purchases.create(
      { supplierId: created[p.s].id, supplierInvoiceNo: p.invoice, purchaseDate: daysAgo(p.ago), items, discount: p.discount, freight: p.freight, paidAmount: p.paid || undefined, paymentMethod: p.method },
      actor,
    );
    posted.push(await purchases.post(draft.id, actor));
    console.log(`+ purchase ${draft.purchaseNumber} (${p.invoice})`);
  }

  // Later payments: one against a bill, two general payments
  if (posted[2]) await suppliers.recordPayment(created[2].id, { amount: 20000, method: 'JAZZCASH', paymentDate: daysAgo(2), reference: 'JC-55120', purchaseId: posted[2].id }, actor);
  await suppliers.recordPayment(created[0].id, { amount: 50000, method: 'CASH', paymentDate: daysAgo(5), note: 'Part settlement of old balance' }, actor);
  await suppliers.recordPayment(created[4].id, { amount: 10000, method: 'EASYPAISA', paymentDate: daysAgo(1), reference: 'EP-77310' }, actor);

  // One draft so the "Draft" state is visible in the demo
  const brake = await ds.getRepository(Product).findOne({ where: { sku: 'BRK-TY-001' } });
  if (brake) {
    const d = await purchases.create({ supplierId: created[1].id, supplierInvoiceNo: 'AKB-PK-4502', items: [{ productId: brake.id, quantity: 10, unitCost: 6400 }] }, actor);
    console.log(`+ draft purchase ${d.purchaseNumber}`);
  }
}

// Demo customers (a mix of types, some with udhaar). Skipped if real customers already exist.
const SAMPLE_CUSTOMERS = [
  { name: 'Tariq Motors Workshop', phone: '0300-8472911', customerType: 'workshop', city: 'Lahore', address: 'Plot 14, St 2, Badami Bagh Auto Market', creditLimit: 150000, openingBalance: 45200 },
  { name: 'Al-Hafiz Auto Fleet Services', phone: '0321-4567890', customerType: 'wholesale', city: 'Lahore', address: 'Gulberg III', creditLimit: 200000, openingBalance: 84500 },
  { name: 'Shahzad Auto Care', phone: '0333-7654321', customerType: 'workshop', city: 'Lahore', address: 'Faisal Town', creditLimit: 50000, openingBalance: 54000 },
  { name: 'Malik Naveed Autos', phone: '0302-1122334', customerType: 'retail', city: 'Lahore', address: 'Montgomery Road', creditLimit: 75000, openingBalance: 0 },
  { name: 'Prime Wheels Garage', phone: '0312-9988776', customerType: 'workshop', city: 'Multan', address: 'Multan Road', creditLimit: 100000, openingBalance: 38900 },
  { name: 'Usman Honda Specialist', phone: '0345-5544332', customerType: 'retail', city: 'Lahore', address: 'Township', creditLimit: 0, openingBalance: 0 },
  { name: 'Ali Raza', phone: '0300-1112233', customerType: 'retail', city: 'Lahore', address: '', creditLimit: 20000, openingBalance: 12000 },
  { name: 'Bashir Brothers Transport', phone: '0322-4455667', customerType: 'wholesale', city: 'Sheikhupura', address: '', creditLimit: 120000, openingBalance: 0 },
];

async function seedCustomers(ds: DataSource, customers: CustomersService) {
  if ((await ds.getRepository(Customer).count({ where: { isWalkIn: false } })) > 0) { console.log('= demo customers already exist'); return; }
  const owner = await ds.getRepository(User).findOneByOrFail({ username: 'malik.wajahat' });
  const actor = { id: owner.id, username: owner.username, roleName: 'owner', ip: null, workstation: 'seed' };
  const user: any = { id: owner.id, permissions: ALL_PERMISSION_CODES };

  const created: { id: string }[] = [];
  for (const c of SAMPLE_CUSTOMERS) {
    const { address, ...rest } = c;
    created.push(await customers.create({ ...rest, phone: normalizePhone(rest.phone) as string, address: address || undefined } as any, actor, user));
    console.log(`+ customer ${c.name}`);
  }
  // A few payments received, so the ledgers have more than one row
  await customers.receivePayment(created[0].id, { amount: 15000, method: 'cash', note: 'Part payment' }, actor);
  await customers.receivePayment(created[1].id, { amount: 30000, method: 'online', reference: 'TXN-7721' }, actor);
  await customers.receivePayment(created[4].id, { amount: 8900, method: 'cash' }, actor);
}

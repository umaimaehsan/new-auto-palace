/**
 * First-time production setup: creates ONE owner account, no demo data.
 * Needs OWNER_USERNAME, OWNER_PASSWORD, OWNER_NAME (environment variables).
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { RbacBootstrapService } from '../rbac/rbac-bootstrap.service';
import { Role } from '../rbac/role.entity';
import { User } from '../users/user.entity';

async function main() {
  const { OWNER_USERNAME: username, OWNER_PASSWORD: password, OWNER_NAME: fullName } = process.env;
  if (!username || !fullName || !password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error('Set OWNER_USERNAME, OWNER_NAME and OWNER_PASSWORD (8+ characters with a letter and a number).');
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  await app.get(RbacBootstrapService).sync();
  const users = app.get(DataSource).getRepository(User);
  if (await users.exists({ where: { username: username.toLowerCase() }, withDeleted: true })) {
    console.log('That username already exists. Nothing changed.');
  } else {
    const role = await app.get(DataSource).getRepository(Role).findOneByOrFail({ name: 'owner' });
    await users.save(
      users.create({
        username: username.toLowerCase(),
        fullName,
        roleId: role.id,
        passwordHash: await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS ?? 10)),
        mustChangePassword: false,
      }),
    );
    console.log(`Owner "${username.toLowerCase()}" created.`);
  }
  await app.close();
}
main().catch((e) => { console.error(e.message); process.exit(1); });

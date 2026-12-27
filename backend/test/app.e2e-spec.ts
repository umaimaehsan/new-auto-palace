import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { RbacBootstrapService } from '../src/rbac/rbac-bootstrap.service';
import { User } from '../src/users/user.entity';
import { Role } from '../src/rbac/role.entity';
import { AuditLog } from '../src/audit/audit-log.entity';

const PASSWORD = 'Test@12345';

describe('New Auto Palace API - Module 1 (auth, RBAC, users, audit)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let http: ReturnType<typeof request>;
  const tokens: Record<string, string> = {};
  const roleIds: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const login = (identifier: string, password = PASSWORD) =>
    api().post('/api/auth/login').send({ identifier, password, workstation: 'till-1' });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();
    ds = app.get(DataSource);
    await ds.synchronize(true); // clean slate
    await app.get(RbacBootstrapService).sync();

    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const r of await ds.getRepository(Role).find()) roleIds[r.name] = r.id;
    for (const [username, role] of [['owner1', 'owner'], ['cashier1', 'cashier'], ['manager1', 'manager']] as const) {
      await ds.getRepository(User).save(
        ds.getRepository(User).create({ username, fullName: `${role} user`, roleId: roleIds[role], passwordHash: hash, mustChangePassword: false }),
      );
    }
    for (const u of ['owner1', 'cashier1', 'manager1']) {
      const res = await login(u);
      tokens[u] = res.body.accessToken;
    }
    http = api();
  });

  afterAll(async () => {
    await app.close();
  });

  // ------------------------------------------------------------ authentication
  describe('Authentication', () => {
    it('logs in with valid credentials and returns token + permissions', async () => {
      const res = await login('owner1').expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.user.role.name).toBe('owner');
      expect(res.body.user.permissions).toContain('audit.view');
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/);
    });

    it('rejects a wrong password with 401 and logs LOGIN_FAILED', async () => {
      await login('owner1', 'wrong-password-1').expect(401);
      const row = await ds.getRepository(AuditLog).findOne({ where: { action: 'LOGIN_FAILED' }, order: { createdAt: 'DESC' } });
      expect(row?.outcome).toBe('failure');
      expect(JSON.stringify(row)).not.toContain('wrong-password-1');
    });

    it('rejects an invalid login body with 400 and field messages', async () => {
      const res = await api().post('/api/auth/login').send({ identifier: '', password: '' }).expect(400);
      expect(res.body.details.length).toBeGreaterThan(0);
    });

    it('rejects requests with no token (401) and with a garbage token (401)', async () => {
      await api().get('/api/auth/me').expect(401);
      await api().get('/api/auth/me').set('Authorization', 'Bearer not.a.token').expect(401);
    });

    it('logout invalidates the token on the server', async () => {
      const t = (await login('manager1')).body.accessToken;
      await api().post('/api/auth/logout').set('Authorization', `Bearer ${t}`).expect(200);
      await api().get('/api/auth/me').set('Authorization', `Bearer ${t}`).expect(401);
      tokens.manager1 = (await login('manager1')).body.accessToken; // fresh session for later tests
    });
  });

  // ------------------------------------------------------------ authorisation
  describe('Authorisation (roles + permissions on the API)', () => {
    it('cashier cannot list users (403)', async () => {
      await api().get('/api/users').set(auth('cashier1')).expect(403);
    });
    it('cashier cannot read the audit log (403)', async () => {
      await api().get('/api/audit-logs').set(auth('cashier1')).expect(403);
    });
    it('manager (no role.manage) cannot edit the permission matrix (403)', async () => {
      await api().put(`/api/roles/${roleIds.cashier}/permissions`).set(auth('manager1')).send({ permissions: [] }).expect(403);
    });
    it('owner can list users and roles', async () => {
      const users = await api().get('/api/users').set(auth('owner1')).expect(200);
      expect(users.body.items.length).toBeGreaterThanOrEqual(3);
      expect(users.body.meta.total).toBeGreaterThanOrEqual(3);
      const roles = await api().get('/api/roles').set(auth('owner1')).expect(200);
      expect(roles.body.map((r: any) => r.name).sort()).toEqual(['cashier', 'inventory', 'manager', 'owner']);
    });
    it('cost/profit/owner-ledger permissions are NOT held by cashier or manager by default', async () => {
      const roles = (await api().get('/api/roles').set(auth('owner1'))).body;
      for (const name of ['cashier', 'manager', 'inventory']) {
        const perms: string[] = roles.find((r: any) => r.name === name).permissions;
        expect(perms).not.toContain('cost.view');
        expect(perms).not.toContain('profit.view');
        expect(perms).not.toContain('owner_ledger.view');
      }
    });
  });

  // ------------------------------------------------------------ CRUD + audit trail
  describe('Users CRUD and audit trail', () => {
    let newId: string;
    const countAudit = (where: Record<string, any>) => ds.getRepository(AuditLog).count({ where });

    it('REJECTS invalid input with consistent error body (400)', async () => {
      const res = await api().post('/api/users').set(auth('owner1'))
        .send({ fullName: 'A', username: 'BAD NAME', roleId: 'x', password: '123' }).expect(400);
      expect(res.body).toMatchObject({ statusCode: 400, path: '/api/users' });
      expect(res.body.details).toEqual(expect.arrayContaining([expect.stringContaining('Username')]));
    });

    it('REJECTS unknown properties (whitelist / mass-assignment protection)', async () => {
      await api().post('/api/users').set(auth('owner1'))
        .send({ fullName: 'Hack Er', username: 'hack.er', roleId: roleIds.cashier, password: 'Passw0rd!', isAdmin: true }).expect(400);
    });

    it('UNAUTHORIZED create: cashier gets 403, no user is created, no success audit entry', async () => {
      const usersBefore = await ds.getRepository(User).count();
      const successBefore = await countAudit({ action: 'CREATE', entityType: 'user' });
      await api().post('/api/users').set(auth('cashier1'))
        .send({ fullName: 'Sneaky', username: 'sneaky.user', roleId: roleIds.cashier, password: 'Passw0rd!' }).expect(403);
      expect(await ds.getRepository(User).count()).toBe(usersBefore);
      expect(await countAudit({ action: 'CREATE', entityType: 'user' })).toBe(successBefore);
      expect(await countAudit({ action: 'ACCESS_DENIED', outcome: 'denied', username: 'cashier1' })).toBeGreaterThan(0);
    });

    it('AUTHORIZED create: owner creates a user (201) and an audit entry is written', async () => {
      const res = await api().post('/api/users').set(auth('owner1')).send({
        fullName: 'Rashid Mehmood', username: 'rashid.pos02', phone: '+92 333 1122334', roleId: roleIds.cashier, password: 'Temp@1234', assignedWorkstation: 'till-2',
      }).expect(201);
      newId = res.body.id;
      expect(res.body).not.toHaveProperty('passwordHash');
      expect(res.body.mustChangePassword).toBe(true);

      const row = await ds.getRepository(AuditLog).findOne({ where: { action: 'CREATE', entityId: newId } });
      expect(row).toBeTruthy();
      expect(row).toMatchObject({ username: 'owner1', entityType: 'user', entityLabel: 'rashid.pos02', outcome: 'success' });
      expect(row!.createdAt).toBeInstanceOf(Date);
    });

    it('AUDIT NEVER CONTAINS SECRETS: no password / token / hash text anywhere in the log', async () => {
      const dump = JSON.stringify(await ds.getRepository(AuditLog).find());
      expect(dump).not.toContain('Temp@1234');
      expect(dump).not.toContain(PASSWORD);
      expect(dump).not.toMatch(/\$2[aby]\$/); // bcrypt hash
      expect(dump).not.toContain(tokens.owner1);
    });

    it('rejects duplicate usernames (409)', async () => {
      await api().post('/api/users').set(auth('owner1')).send({
        fullName: 'Dup User', username: 'rashid.pos02', roleId: roleIds.cashier, password: 'Temp@1234',
      }).expect(409);
    });

    it('READ one + search/filter list', async () => {
      const one = await api().get(`/api/users/${newId}`).set(auth('owner1')).expect(200);
      expect(one.body.username).toBe('rashid.pos02');
      const list = await api().get('/api/users?q=rashid&status=active').set(auth('owner1')).expect(200);
      expect(list.body.items).toHaveLength(1);
      await api().get('/api/users/not-a-uuid').set(auth('owner1')).expect(400);
    });

    it('UPDATE writes an audit entry with a before/after diff', async () => {
      await api().patch(`/api/users/${newId}`).set(auth('owner1')).send({ fullName: 'Rashid M.' }).expect(200);
      const row = await ds.getRepository(AuditLog).findOne({ where: { action: 'UPDATE', entityId: newId } });
      expect(row!.details!.changes.fullName).toEqual({ from: 'Rashid Mehmood', to: 'Rashid M.' });
    });

    it('temporary-password user must change password before using the API (403 PASSWORD_CHANGE_REQUIRED)', async () => {
      const t = (await login('rashid.pos02', 'Temp@1234')).body.accessToken;
      const blocked = await api().get('/api/users').set('Authorization', `Bearer ${t}`).expect(403);
      expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const ch = await api().post('/api/auth/change-password').set('Authorization', `Bearer ${t}`)
        .send({ currentPassword: 'Temp@1234', newPassword: 'Better@5678' }).expect(200);
      await api().get('/api/auth/me').set('Authorization', `Bearer ${ch.body.accessToken}`).expect(200);
      await api().get('/api/auth/me').set('Authorization', `Bearer ${t}`).expect(401); // old token void
    });

    it('DISABLE blocks login and kills live sessions; ENABLE restores it', async () => {
      const t = (await login('rashid.pos02', 'Better@5678')).body.accessToken;
      await api().patch(`/api/users/${newId}/status`).set(auth('owner1')).send({ status: 'disabled' }).expect(200);
      await api().get('/api/auth/me').set('Authorization', `Bearer ${t}`).expect(401);
      await login('rashid.pos02', 'Better@5678').expect(403);
      await api().patch(`/api/users/${newId}/status`).set(auth('owner1')).send({ status: 'active' }).expect(200);
      await login('rashid.pos02', 'Better@5678').expect(200);
    });

    it('DELETE archives (soft delete) with audit and the user can no longer log in', async () => {
      await api().delete(`/api/users/${newId}`).set(auth('owner1')).expect(200);
      expect(await countAudit({ action: 'DELETE', entityId: newId })).toBe(1);
      await login('rashid.pos02', 'Better@5678').expect(401);
      const archived = await api().get('/api/users?status=archived').set(auth('owner1')).expect(200);
      expect(archived.body.items.map((u: any) => u.id)).toContain(newId);
    });

    it('business rules: cannot disable/archive yourself or the last active owner', async () => {
      const me = await ds.getRepository(User).findOneByOrFail({ username: 'owner1' });
      await api().patch(`/api/users/${me.id}/status`).set(auth('owner1')).send({ status: 'disabled' }).expect(403);
      await api().delete(`/api/users/${me.id}`).set(auth('owner1')).expect(403);
    });

    it('privilege escalation: manager cannot create an Owner account', async () => {
      // give the manager user.manage for this test only
      const perm = (await api().get('/api/permissions').set(auth('owner1'))).body;
      expect(perm.find((p: any) => p.code === 'user.manage')).toBeTruthy();
      const mgr = await ds.getRepository(Role).findOneOrFail({ where: { name: 'manager' }, relations: { permissions: true } });
      const userManage = await ds.getRepository('Permission').findOneByOrFail({ code: 'user.manage' } as any);
      mgr.permissions.push(userManage as any);
      await ds.getRepository(Role).save(mgr);
      const t = (await login('manager1')).body.accessToken;
      await api().post('/api/users').set('Authorization', `Bearer ${t}`)
        .send({ fullName: 'Fake Owner', username: 'fake.owner', roleId: roleIds.owner, password: 'Passw0rd!' }).expect(403);
    });
  });

  // ------------------------------------------------------------ permission matrix
  describe('Role permission matrix', () => {
    it('owner can change a role matrix; audit records added/removed; owner role is locked', async () => {
      const res = await api().put(`/api/roles/${roleIds.cashier}/permissions`).set(auth('owner1'))
        .send({ permissions: ['dashboard.view', 'pos.use', 'product.view'] }).expect(200);
      expect(res.body.removed).toEqual(expect.arrayContaining(['sale.view']));
      const row = await ds.getRepository(AuditLog).findOne({ where: { action: 'PERMISSIONS_CHANGE' }, order: { createdAt: 'DESC' } });
      expect(row!.entityLabel).toBe('POS Cashier');
      await api().put(`/api/roles/${roleIds.owner}/permissions`).set(auth('owner1')).send({ permissions: [] }).expect(400);
      await api().put(`/api/roles/${roleIds.cashier}/permissions`).set(auth('owner1')).send({ permissions: ['not.real'] }).expect(400);
    });
  });

  // ------------------------------------------------------------ audit review
  describe('Audit review (admin only)', () => {
    it('owner can filter the audit log by action, outcome and text', async () => {
      const res = await api().get('/api/audit-logs?action=CREATE&entityType=user').set(auth('owner1')).expect(200);
      expect(res.body.items.every((i: any) => i.action === 'CREATE')).toBe(true);
      const denied = await api().get('/api/audit-logs?outcome=denied').set(auth('owner1')).expect(200);
      expect(denied.body.items.length).toBeGreaterThan(0);
      const text = await api().get('/api/audit-logs?q=rashid').set(auth('owner1')).expect(200);
      expect(text.body.items.length).toBeGreaterThan(0);
    });
    it('there is no endpoint to modify or delete audit rows (404)', async () => {
      const row = await ds.getRepository(AuditLog).findOneOrFail({ where: {} });
      await api().delete(`/api/audit-logs/${row.id}`).set(auth('owner1')).expect(404);
      await api().patch(`/api/audit-logs/${row.id}`).set(auth('owner1')).send({ action: 'X' }).expect(404);
    });
  });

  it('health endpoint is public', async () => {
    await http.get('/api/health').expect(200);
  });
});

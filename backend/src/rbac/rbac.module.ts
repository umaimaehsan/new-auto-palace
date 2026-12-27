import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from './role.entity';
import { Permission } from './permission.entity';
import { RolesService } from './roles.service';
import { RolesController } from './roles.controller';
import { RbacBootstrapService } from './rbac-bootstrap.service';

@Module({
  imports: [TypeOrmModule.forFeature([Role, Permission])],
  controllers: [RolesController],
  providers: [RolesService, RbacBootstrapService],
  exports: [RolesService, RbacBootstrapService, TypeOrmModule],
})
export class RbacModule {}

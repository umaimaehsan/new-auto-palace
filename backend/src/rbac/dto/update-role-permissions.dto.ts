import { ArrayMaxSize, IsArray, IsString, MaxLength } from 'class-validator';

export class UpdateRolePermissionsDto {
  /** Complete list of permission codes the role should hold after the change. */
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  permissions: string[];
}

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  roleId: string;
  roleName: string;
  roleDisplayName: string;
  permissions: string[];
  mustChangePassword: boolean;
}

/** Who performed the action + where from. Passed from controllers into services for the audit trail. */
export interface RequestActor {
  id: string | null;
  username: string | null;
  roleName: string | null;
  ip: string | null;
  workstation: string | null;
}

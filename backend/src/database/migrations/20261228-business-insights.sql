-- New Auto Palace: business insights / discount approvals
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Apply once to the production PostgreSQL database before deploying the new backend.
-- This is additive: it does not alter or delete existing business data.
CREATE TABLE IF NOT EXISTS discount_approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by_id uuid NOT NULL,
  requested_by_username varchar(60) NOT NULL,
  subtotal numeric(12,2) NOT NULL,
  discount_type varchar(12) NOT NULL CHECK (discount_type IN ('amount','percentage')),
  discount_value numeric(12,2) NOT NULL,
  reason text NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','used')),
  reviewed_by_id uuid NULL,
  reviewed_by_username varchar(60) NULL,
  review_note text NULL,
  sale_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_discount_approval_requested_by ON discount_approval_requests(requested_by_id);
CREATE INDEX IF NOT EXISTS idx_discount_approval_status ON discount_approval_requests(status);

-- Seed the new permission before linking it to the existing manager role.
INSERT INTO permissions (code, module, label, description, sensitive)
VALUES ('approval.manage', 'POS & Counter Operations', 'Review discount approvals', 'Approve or reject staff discount requests.', false)
ON CONFLICT (code) DO NOTHING;

-- Grant the newly introduced review permission to the existing system manager role.
-- New manager roles also receive this permission from the role bootstrap catalogue.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'manager' AND p.code = 'approval.manage'
ON CONFLICT DO NOTHING;

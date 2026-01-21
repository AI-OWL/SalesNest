"""
RBAC Role-Permissions Model

Stores which permission keys are granted to which role.
"""

from datetime import datetime

from sqlalchemy import Column, DateTime, PrimaryKeyConstraint, String

from . import Base


class RBACRolePermission(Base):
    __tablename__ = "rbac_role_permissions"

    role = Column(String(50), nullable=False)
    permission_key = Column(String(100), nullable=False)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    __table_args__ = (PrimaryKeyConstraint("role", "permission_key", name="rbac_role_perm_pk"),)

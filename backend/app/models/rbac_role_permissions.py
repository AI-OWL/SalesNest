"""
RbacRolePermission Model — Permission matrix for RBAC roles.

The permission matrix uses (role, permission_key) as a composite primary key.
If a row exists, the role has that permission. Missing rows = no permission.
"""

from datetime import datetime

from sqlalchemy import Column, DateTime, String

from . import Base


class RbacRolePermission(Base):
    __tablename__ = "rbac_role_permissions"

    role = Column(String(30), primary_key=True, nullable=False)
    permission_key = Column(String(100), primary_key=True, nullable=False)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

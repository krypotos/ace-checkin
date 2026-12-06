"""Add members.name_search for accent-insensitive search and voided_at on entry/payment logs

Revision ID: 003
Revises: 002
Create Date: 2026-12-06

This migration:
1. Adds members.name_search (lowercased, accent-stripped name) and backfills it
2. Adds voided_at to entry_logs and payment_logs so mistaken records can be undone
   without deleting them
"""

import sqlalchemy as sa

from alembic import op
from app.text import normalize_for_search

# revision identifiers, used by Alembic.
revision = "003"
down_revision = "002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "members",
        sa.Column("name_search", sa.String(255), nullable=False, server_default=""),
    )

    # Backfill in Python so the normalization matches the application exactly
    conn = op.get_bind()
    members = sa.table(
        "members",
        sa.column("id", sa.Integer),
        sa.column("name", sa.String),
        sa.column("name_search", sa.String),
    )
    for member_id, name in conn.execute(sa.select(members.c.id, members.c.name)).fetchall():
        conn.execute(
            members.update()
            .where(members.c.id == member_id)
            .values(name_search=normalize_for_search(name))
        )

    op.alter_column("members", "name_search", server_default=None)
    op.create_index(op.f("ix_members_name_search"), "members", ["name_search"])

    op.add_column("entry_logs", sa.Column("voided_at", sa.DateTime(), nullable=True))
    op.add_column("payment_logs", sa.Column("voided_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("payment_logs", "voided_at")
    op.drop_column("entry_logs", "voided_at")
    op.drop_index(op.f("ix_members_name_search"), table_name="members")
    op.drop_column("members", "name_search")

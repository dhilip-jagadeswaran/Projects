"""Initial schema for users, sessions, meals, and meal_items.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-19
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSONType = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("preferred_lang", sa.String(length=8), nullable=False, server_default="en"),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_username", "users", ["username"], unique=True)

    op.create_table(
        "user_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    op.create_index("ix_user_sessions_token_hash", "user_sessions", ["token_hash"], unique=True)

    op.create_table(
        "meals",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("meal_category", sa.String(length=32), nullable=False),
        sa.Column("photo_path", sa.String(length=512), nullable=False),
        sa.Column("user_notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("ai_status", sa.String(length=32), nullable=False, server_default="pending"),
        sa.Column("ai_model", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("ai_raw_json", JSONType, nullable=True),
        sa.Column("ai_disclaimer", sa.Text(), nullable=False),
        sa.Column("ai_error", sa.Text(), nullable=True),
        sa.Column("sheets_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sheets_sync_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_meals_recorded_at", "meals", ["recorded_at"])
    op.create_index("ix_meals_user_recorded", "meals", ["user_id", "recorded_at"])

    op.create_table(
        "meal_items",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("meal_id", sa.String(length=36), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("name_en", sa.String(length=160), nullable=False),
        sa.Column("name_ta", sa.String(length=160), nullable=False, server_default=""),
        sa.Column("is_mixed_dish", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("observed_components", JSONType, nullable=False),
        sa.Column("portion_text", sa.String(length=160), nullable=False, server_default=""),
        sa.Column("portion_uncertainty", sa.String(length=16), nullable=False, server_default="medium"),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("is_uncertain", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("uncertainty_reason", sa.Text(), nullable=False, server_default=""),
        sa.Column("categories", JSONType, nullable=False),
        sa.Column("protein_g", sa.Float(), nullable=True),
        sa.Column("carbs_g", sa.Float(), nullable=True),
        sa.Column("fat_g", sa.Float(), nullable=True),
        sa.Column("fibre_g", sa.Float(), nullable=True),
        sa.Column("fruit_servings", sa.Float(), nullable=True),
        sa.Column("vegetable_servings", sa.Float(), nullable=True),
        sa.Column("is_user_corrected", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(["meal_id"], ["meals.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_meal_items_meal_id", "meal_items", ["meal_id"])


def downgrade() -> None:
    op.drop_index("ix_meal_items_meal_id", table_name="meal_items")
    op.drop_table("meal_items")
    op.drop_index("ix_meals_user_recorded", table_name="meals")
    op.drop_index("ix_meals_recorded_at", table_name="meals")
    op.drop_table("meals")
    op.drop_index("ix_user_sessions_token_hash", table_name="user_sessions")
    op.drop_index("ix_user_sessions_user_id", table_name="user_sessions")
    op.drop_table("user_sessions")
    op.drop_index("ix_users_username", table_name="users")
    op.drop_table("users")

"""Initial schema.

The initial migration creates the schema from the ORM metadata rather than
transcribing every table by hand. Later migrations must be written explicitly
(`alembic revision --autogenerate` against a database at this revision), because
this one always builds whatever the models say today.
"""
from alembic import op
import sqlalchemy as sa

from scanner.db.models import Base

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    bind = op.get_bind()
    Base.metadata.create_all(bind)
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_signals_embedding_hnsw ON signals "
        "USING hnsw (embedding vector_cosine_ops)"
    )


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind)

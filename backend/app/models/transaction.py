import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, Enum as SAEnum, ForeignKey, Index, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.enums.transaction_status import TransactionStatus
from app.enums.transaction_type import TransactionType


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reference: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    type: Mapped[TransactionType] = mapped_column(
        SAEnum(TransactionType, name="transaction_type"), nullable=False
    )
    status: Mapped[TransactionStatus] = mapped_column(
        SAEnum(TransactionStatus, name="transaction_status"),
        nullable=False,
        default=TransactionStatus.COMPLETED,
        server_default="COMPLETED",
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(19, 4), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="EUR", server_default="EUR")
    from_account_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("accounts.id"), nullable=True, index=True
    )
    to_account_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("accounts.id"), nullable=True, index=True
    )
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        CheckConstraint("amount > 0", name="chk_txn_positive_amount"),
        CheckConstraint(
            "(type = 'DEPOSIT'    AND from_account_id IS NULL     AND to_account_id IS NOT NULL) OR "
            "(type = 'WITHDRAWAL' AND from_account_id IS NOT NULL AND to_account_id IS NULL)     OR "
            "(type = 'TRANSFER'   AND from_account_id IS NOT NULL AND to_account_id IS NOT NULL "
            "AND from_account_id <> to_account_id)",
            name="chk_txn_shape",
        ),
        Index("idx_txn_created_at", "created_at"),
    )

    from_account: Mapped["Account | None"] = relationship(
        "Account", foreign_keys=[from_account_id], back_populates="outgoing_transactions"
    )
    to_account: Mapped["Account | None"] = relationship(
        "Account", foreign_keys=[to_account_id], back_populates="incoming_transactions"
    )

"""
Monopoly-python fallback parser.

Wraps the `monopoly-python` library (https://github.com/ben-bowen/monopoly-python).
Gracefully handles ImportError so the pipeline degrades to the next fallback
if the library is not installed.
"""

import logging
from typing import Optional

from .base import BaseParser
from ..normalizer.categorizer import categorize

logger = logging.getLogger(__name__)


class MonopolyParser(BaseParser):
    """
    Second-stage fallback using the monopoly-python library.

    Supports most European retail bank PDF formats.
    Returns None from parse() when the library is unavailable or parsing fails,
    so the pipeline can continue to the next parser.
    """

    def _detect(self, text: str) -> bool:
        """Monopoly is a catch-all — it will attempt any PDF."""
        try:
            import monopoly.banks  # noqa: F401
            return True
        except ImportError:
            logger.warning("monopoly-python not installed — skipping MonopolyParser")
            return False

    def parse(self, pdf_path: str) -> Optional[dict]:  # type: ignore[override]
        """
        Attempt to parse using monopoly-python.

        Returns None if monopoly is not installed, the PDF is not supported,
        or any exception occurs.
        """
        try:
            from monopoly.pipeline import Pipeline  # type: ignore

            pipeline = Pipeline(file_path=pdf_path)
            bank = pipeline.detect_bank()
            if bank is None:
                logger.debug("MonopolyParser: bank not detected for %s", pdf_path)
                return None

            statement = pipeline.extract()
            if statement is None:
                return None

            transactions = self._convert(statement.transactions)
            meta = getattr(statement, "metadata", None)

            return {
                "bankName":      getattr(meta, "bank_name", "Unknown") if meta else "Unknown",
                "accountHolder": getattr(meta, "account_holder", "Unknown") if meta else "Unknown",
                "periodStart":   self._fmt_date(getattr(meta, "start_date", None) if meta else None),
                "periodEnd":     self._fmt_date(getattr(meta, "end_date", None) if meta else None),
                "currency":      getattr(meta, "currency", "EUR") if meta else "EUR",
                "transactions":  transactions,
                "source":        "monopoly-py",
            }

        except ImportError:
            logger.warning("monopoly-python not installed")
            return None
        except Exception as exc:
            logger.warning("MonopolyParser failed: %s", exc)
            return None

    # ── Helpers ──────────────────────────────────────────────────────────────

    @staticmethod
    def _fmt_date(d) -> str:
        if d is None:
            return ""
        try:
            return d.strftime("%Y-%m-%d")
        except Exception:
            return str(d)[:10]

    @staticmethod
    def _convert(raw_transactions) -> list[dict]:
        out = []
        for tx in raw_transactions or []:
            try:
                amount_raw = float(getattr(tx, "amount", 0) or 0)
                is_credit  = amount_raw > 0
                amount     = abs(amount_raw)
                desc       = str(getattr(tx, "description", "") or "")
                date_val   = getattr(tx, "date", None)
                date_str   = (
                    date_val.strftime("%Y-%m-%d")
                    if hasattr(date_val, "strftime")
                    else str(date_val)[:10]
                )
                balance_raw = getattr(tx, "balance", None)
                balance     = float(balance_raw) if balance_raw is not None else None

                out.append({
                    "date":        date_str,
                    "description": desc,
                    "amount":      amount,
                    "isCredit":    is_credit,
                    "category":    categorize(desc, is_credit),
                    "balance":     balance,
                })
            except Exception as exc:
                logger.debug("Skipping monopoly transaction: %s", exc)
        return out

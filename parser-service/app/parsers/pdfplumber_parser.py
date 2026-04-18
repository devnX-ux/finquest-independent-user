"""
pdfplumber + Camelot last-resort fallback parser.

Strategy:
  1. Try Camelot to extract table rows (works well for tabular PDFs).
  2. If Camelot finds no tables or raises, fall back to pdfplumber text + regex.

This parser intentionally has a low confidence threshold — it attempts to
extract *something* useful from any PDF rather than failing entirely.
"""

import logging
import re
from typing import Optional

import pdfplumber

from .base import BaseParser
from ..normalizer.categorizer import categorize

logger = logging.getLogger(__name__)

# Generic date patterns covering common bank statement formats
_DATE_PATTERNS = [
    re.compile(r"(\d{4}[-/]\d{2}[-/]\d{2})"),                         # 2026-01-15
    re.compile(r"(\d{2}[-/]\d{2}[-/]\d{4})"),                         # 15/01/2026
    re.compile(r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(\d{4})", re.IGNORECASE),
]

_MONTHS_SHORT = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5,  "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}

_AMOUNT_RE = re.compile(r"[-+]?\s*\d{1,3}(?:[,\s]\d{3})*(?:\.\d{1,2})?")


def _normalise_date(raw: str) -> Optional[str]:
    """Try to produce YYYY-MM-DD from whatever date string we found."""
    # ISO-ish: 2026-01-15 or 2026/01/15
    m = re.match(r"(\d{4})[-/](\d{2})[-/](\d{2})", raw)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    # DD/MM/YYYY or DD-MM-YYYY
    m = re.match(r"(\d{2})[-/](\d{2})[-/](\d{4})", raw)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    # Month name
    m = re.match(r"(\w{3})\s+(\d{1,2}),?\s+(\d{4})", raw, re.IGNORECASE)
    if m:
        mon = _MONTHS_SHORT.get(m.group(1).lower())
        if mon:
            return f"{m.group(3)}-{str(mon).zfill(2)}-{str(int(m.group(2))).zfill(2)}"
    return None


def _parse_amount(s: str) -> float:
    cleaned = re.sub(r"[,\s]", "", s.strip())
    try:
        return abs(float(cleaned))
    except ValueError:
        return 0.0


class PdfPlumberParser(BaseParser):
    """Generic fallback — tries Camelot tables first, then text regex."""

    def _detect(self, text: str) -> bool:
        # Always attempt — this is the last resort
        return True

    def parse(self, pdf_path: str) -> dict:
        transactions = self._try_camelot(pdf_path)
        if not transactions:
            transactions = self._try_text(pdf_path)

        return {
            "bankName":      "Unknown",
            "accountHolder": "Unknown",
            "periodStart":   "",
            "periodEnd":     "",
            "currency":      "EUR",
            "transactions":  transactions,
            "source":        "pdfplumber-fallback",
        }

    # ── Camelot path ─────────────────────────────────────────────────────────

    def _try_camelot(self, pdf_path: str) -> list[dict]:
        try:
            import camelot  # type: ignore

            tables = camelot.read_pdf(pdf_path, pages="all", flavor="lattice")
            if not tables:
                tables = camelot.read_pdf(pdf_path, pages="all", flavor="stream")
            if not tables:
                return []

            transactions: list[dict] = []
            for table in tables:
                df = table.df
                transactions.extend(self._rows_to_transactions(df))
            return transactions

        except ImportError:
            logger.debug("camelot not installed — skipping table extraction")
            return []
        except Exception as exc:
            logger.debug("Camelot failed: %s", exc)
            return []

    @staticmethod
    def _rows_to_transactions(df) -> list[dict]:
        """
        Heuristically identify date / description / amount columns and parse rows.
        Works on most tabular statement layouts.
        """
        transactions: list[dict] = []

        if df.empty or len(df.columns) < 2:
            return []

        # Detect date column index
        date_col = None
        desc_col = None
        amount_col = None

        for col_idx, col in enumerate(df.columns):
            sample = df[col].astype(str).str.strip()
            date_matches = sum(
                1 for v in sample
                if any(pat.search(v) for pat in _DATE_PATTERNS)
            )
            amt_matches = sum(
                1 for v in sample
                if _AMOUNT_RE.search(v)
            )
            if date_col is None and date_matches > len(df) * 0.3:
                date_col = col_idx
            if amount_col is None and amt_matches > len(df) * 0.3:
                amount_col = col_idx

        if date_col is None or amount_col is None:
            return []

        # Pick description column as the widest text column not already assigned
        used = {date_col, amount_col}
        for col_idx in range(len(df.columns)):
            if col_idx not in used:
                desc_col = col_idx
                break

        for _, row in df.iterrows():
            try:
                cells = list(row.astype(str))

                raw_date = cells[date_col].strip()
                date_str = _normalise_date(raw_date)
                if not date_str:
                    continue

                raw_amount = cells[amount_col].strip()
                amount = _parse_amount(raw_amount)
                if amount == 0:
                    continue

                description = cells[desc_col].strip() if desc_col is not None else ""
                is_credit   = "+" in raw_amount or "CR" in raw_amount.upper() or (desc_col is not None and "SALARY" in cells[desc_col].upper())

                transactions.append({
                    "date":        date_str,
                    "description": description,
                    "amount":      amount,
                    "isCredit":    is_credit,
                    "category":    categorize(description, is_credit),
                    "balance":     None,
                })
            except Exception:
                continue

        return transactions

    # ── Text regex path ───────────────────────────────────────────────────────

    def _try_text(self, pdf_path: str) -> list[dict]:
        """
        Last-resort: scan raw text lines for lines that start with a date
        and contain at least one amount.
        """
        raw = self._raw_text(pdf_path)
        transactions: list[dict] = []

        for line in raw.split("\n"):
            line = line.strip()
            if not line:
                continue

            date_str: Optional[str] = None
            for pat in _DATE_PATTERNS:
                m = pat.search(line)
                if m:
                    date_str = _normalise_date(m.group(0))
                    if date_str:
                        break

            if not date_str:
                continue

            amounts = _AMOUNT_RE.findall(line)
            if not amounts:
                continue

            amount = _parse_amount(amounts[-1])
            if amount == 0:
                continue

            raw_amt_str = str(amounts[-1])
            is_credit = "+" in raw_amt_str or "CR" in line.upper()
            description = re.sub(r"\d", "", line).strip()[:120]

            transactions.append({
                "date":        date_str,
                "description": description,
                "amount":      abs(amount),
                "isCredit":    is_credit,
                "category":    categorize(description, is_credit),
                "balance":     None,
            })

        return transactions

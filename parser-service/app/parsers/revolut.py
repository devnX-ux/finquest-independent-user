"""
Revolut PDF statement parser — en-GB format.

pdfplumber extracts Revolut en-GB statements as:

  5 Jan 2026 Transfer from ARCHANA ANANDAPADMANABHAN €1.00 €1.12
  Reference: From Archana A
  From: ARCHANA ANANDAPADMANABHAN

Date format : D Mon YYYY  (day-first, no comma)
Columns     : Date | Description | Money out | Money in | Balance
Amount cols : 2 amounts per line — first is the tx amount, last is balance
Credit/debit: determined by From:/To: annotation, then description keywords, then balance delta
"""

import re
from typing import Optional

from .base import BaseParser
from ..normalizer.categorizer import categorize

# ── Month lookup ─────────────────────────────────────────────────────────────
_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5,  "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
    # full names (used in period line "1 January 2026")
    "january": 1, "february": 2, "march": 3, "april": 4,
    "june": 6, "july": 7, "august": 8, "september": 9,
    "october": 10, "november": 11, "december": 12,
}

# en-GB date: "5 Jan 2026"
_DATE_RE = re.compile(
    r"^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})",
    re.IGNORECASE,
)

_AMOUNT_RE = re.compile(r"€([\d,]+\.?\d*)")

# ── Page header / footer lines to strip ──────────────────────────────────────
# Keep patterns narrow — never use [\s\S]*? that can swallow transactions.
_HEADER_PATTERNS = [
    # Repeated page header  "EUR Statement\nGenerated on...\nRevolut Bank UAB"
    re.compile(r"EUR Statement\nGenerated on[^\n]+\nRevolut Bank UAB\n?", re.IGNORECASE),
    # Footer boilerplate block (Report lost … up to and including the iidraudimas line)
    re.compile(r"Report lost or stolen card[^\n]*\n", re.IGNORECASE),
    re.compile(r"LB\d+\.[^\n]*\n"),
    re.compile(r"\+370[^\n]*\n"),
    re.compile(r"Get help directly in app[^\n]*\n", re.IGNORECASE),
    re.compile(r"Scan the QR code[^\n]*\n", re.IGNORECASE),
    re.compile(r"[^\n]*www\.iidraudimas\.lt[^\n]*\n?"),
    re.compile(r"©\s*\d{4}\s*Revolut[^\n]*\n?"),
    # Column header row
    re.compile(r"Date\s+Description\s+Money out\s+Money in[^\n]*\n?", re.IGNORECASE),
    re.compile(r"Start date\s+Description[^\n]*\n?", re.IGNORECASE),
]

# Account holder: all-caps line, 6+ chars, not a boilerplate keyword
_ALLCAPS_RE = re.compile(r"^[A-Z][A-Z\s]{5,}$")
_SKIP_WORDS = re.compile(r"REVOLUT|BANK|EUR|STATEMENT|BALANCE|ACCOUNT|PENDING|DATE|TOTAL|OPENING|CLOSING|PRODUCT")


def _clean_text(raw: str) -> str:
    text = raw
    for pat in _HEADER_PATTERNS:
        text = pat.sub("\n", text)
    return text


def _to_iso(day: str, mon: str, year: str) -> str:
    """Convert day-first Revolut date parts to YYYY-MM-DD."""
    m = str(_MONTHS.get(mon[:3].lower(), 1)).zfill(2)
    d = str(int(day)).zfill(2)
    return f"{year}-{m}-{d}"


def _parse_period_date(s: str) -> str:
    """Parse 'D Month YYYY' or 'D Mon YYYY' → YYYY-MM-DD."""
    m = re.match(r"(\d{1,2})\s+(\w+)\s+(\d{4})", s.strip())
    if not m:
        return ""
    mon_num = _MONTHS.get(m.group(2).lower())
    if not mon_num:
        mon_num = _MONTHS.get(m.group(2)[:3].lower())
    if not mon_num:
        return ""
    return f"{m.group(3)}-{str(mon_num).zfill(2)}-{str(int(m.group(1))).zfill(2)}"


class RevolutParser(BaseParser):
    """Primary parser for Revolut Bank UAB PDF statements (en-GB format)."""

    def _detect(self, text: str) -> bool:
        return bool(
            re.search(r"Revolut Bank UAB", text, re.IGNORECASE)
            or re.search(r"revolut\.com", text, re.IGNORECASE)
        )

    def parse(self, pdf_path: str) -> dict:
        raw = self._raw_text(pdf_path)
        return self._parse_text(raw)

    # ── Internal logic ───────────────────────────────────────────────────────

    def _parse_text(self, raw_text: str) -> dict:
        text  = _clean_text(raw_text)
        lines = [l.strip() for l in text.split("\n") if l.strip()]

        account_holder = self._extract_holder(lines)
        period_start, period_end = self._extract_period(raw_text)
        transactions = self._extract_transactions(lines)

        return {
            "bankName":      "Revolut",
            "accountHolder": account_holder,
            "periodStart":   period_start,
            "periodEnd":     period_end,
            "currency":      "EUR",
            "transactions":  transactions,
            "source":        "revolut-py",
        }

    @staticmethod
    def _extract_holder(lines: list[str]) -> str:
        for line in lines[:30]:
            if _ALLCAPS_RE.match(line) and not _SKIP_WORDS.search(line):
                return line.strip()
        return "Unknown"

    @staticmethod
    def _extract_period(text: str):
        # "Account transactions from 1 January 2026 to 11 April 2026"
        m = re.search(
            r"transactions from\s+(\d{1,2}\s+\w+\s+\d{4})\s+to\s+(\d{1,2}\s+\w+\s+\d{4})",
            text, re.IGNORECASE,
        )
        if m:
            return _parse_period_date(m.group(1)), _parse_period_date(m.group(2))
        return "", ""

    @staticmethod
    def _extract_transactions(lines: list[str]) -> list[dict]:
        transactions: list[dict] = []
        prev_balance: Optional[float] = None

        for i, line in enumerate(lines):
            dm = _DATE_RE.match(line)
            if not dm:
                continue

            rest = line[dm.end():].strip()

            # Skip any remaining header-like rows
            if re.match(r"^(Description|Date|Balance)", rest, re.IGNORECASE):
                continue

            # Collect all € amounts on this line
            amounts = [
                float(m.group(1).replace(",", ""))
                for m in _AMOUNT_RE.finditer(rest)
            ]
            # Need at least: tx_amount + balance
            if len(amounts) < 2:
                continue

            balance     = amounts[-1]
            main_amount = amounts[0]

            # Description = text before the first €
            euro_idx    = rest.find("€")
            description = rest[:euro_idx].strip() if euro_idx > 0 else rest.strip()
            if not description:
                continue

            # ── Determine credit/debit ────────────────────────────────────
            is_credit: Optional[bool] = None

            # 1. Peek at annotation lines for From: / To:
            for j in range(i + 1, min(i + 6, len(lines))):
                nl = lines[j]
                if _DATE_RE.match(nl):
                    break
                if re.match(r"^From:", nl, re.IGNORECASE):
                    is_credit = True
                    break
                if re.match(r"^To:", nl, re.IGNORECASE):
                    is_credit = False
                    break

            # 2. Keyword fallback
            if is_credit is None:
                if re.match(
                    r"^(Transfer from|Payment from|Received from|Top-up|Cashback)",
                    description, re.IGNORECASE,
                ):
                    is_credit = True
                elif re.match(
                    r"^(Transfer to|Payment to|To )",
                    description, re.IGNORECASE,
                ):
                    is_credit = False
                elif prev_balance is not None:
                    is_credit = (balance - prev_balance) > 0
                else:
                    is_credit = False

            prev_balance = balance

            transactions.append({
                "date":        _to_iso(dm.group(1), dm.group(2), dm.group(3)),
                "description": description,
                "amount":      main_amount,
                "isCredit":    bool(is_credit),
                "category":    categorize(description, bool(is_credit)),
                "balance":     balance,
            })

        return transactions

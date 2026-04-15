"""
Revolut PDF statement parser.

Ports parsers/revolut.js exactly — same detection heuristic, same
balance-delta credit/debit logic, same annotation-line peeking (From:/To:),
same page-header cleaning, same account-holder extraction.
"""

import re
from typing import Optional

from .base import BaseParser
from ..normalizer.categorizer import categorize

# ── Date / amount regexes ────────────────────────────────────────────────────
_MONTHS = {
    "Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4,
    "May": 5, "Jun": 6, "Jul": 7, "Aug": 8,
    "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12,
}
_DATE_RE   = re.compile(r"^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),\s+(\d{4})")
_AMOUNT_RE = re.compile(r"€([\d,]+\.?\d*)")

# ── Page-header noise patterns ───────────────────────────────────────────────
_HEADER_PATTERNS = [
    re.compile(r"EUR Statement[\s\S]*?www\.iidraudimas\.lt\n?"),
    re.compile(r"Page\s+of\s+\d+\d+[^\n]*\n?"),
    re.compile(r"©\s*\d{4}.*?\n"),
    re.compile(r"Report lost or stolen card[\s\S]*?Scan the QR code\n?"),
    re.compile(r"\+370.*?\n"),
]

# Account holder: all-caps line that is NOT a Revolut boilerplate keyword
_ALLCAPS_RE  = re.compile(r"^[A-Z][A-Z\s]{5,}$")
_SKIP_WORDS  = re.compile(r"REVOLUT|BANK|EUR|STATEMENT|BALANCE|ACCOUNT|PENDING|DATE")


def _clean_text(raw: str) -> str:
    text = raw
    for pat in _HEADER_PATTERNS:
        text = pat.sub("\n", text)
    return text


def _to_iso(mon: str, day: str, year: str) -> str:
    m = str(_MONTHS.get(mon[:3], 1)).zfill(2)
    d = str(int(day)).zfill(2)
    return f"{year}-{m}-{d}"


def _parse_date_str(s: str) -> str:
    """Parse 'Month D, YYYY' → 'YYYY-MM-DD'."""
    m = re.match(r"(\w+)\s+(\d+),\s+(\d+)", s)
    return _to_iso(m.group(1)[:3], m.group(2), m.group(3)) if m else ""


class RevolutParser(BaseParser):
    """Primary parser for Revolut Bank UAB PDF statements."""

    # ── BaseParser contract ──────────────────────────────────────────────────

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
        period_start, period_end = self._extract_period(text)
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

    # ── Helpers ──────────────────────────────────────────────────────────────

    @staticmethod
    def _extract_holder(lines: list[str]) -> str:
        for line in lines[:30]:
            if _ALLCAPS_RE.match(line) and not _SKIP_WORDS.search(line):
                return line.strip()
        return "Unknown"

    @staticmethod
    def _extract_period(text: str):
        m = re.search(
            r"from\s+(\w+ \d+, \d{4})\s+to\s+(\w+ \d+, \d{4})", text, re.IGNORECASE
        )
        if m:
            return _parse_date_str(m.group(1)), _parse_date_str(m.group(2))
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

            # Skip column-header rows
            if rest.startswith("Description"):
                continue

            # Collect all € amounts on this line
            amounts = [
                float(m.group(1).replace(",", ""))
                for m in _AMOUNT_RE.finditer(rest)
            ]
            if len(amounts) < 2:
                continue

            balance     = amounts[-1]
            main_amount = amounts[0]

            # Description = text before first €
            euro_idx = rest.find("€")
            description = rest[:euro_idx].strip() if euro_idx > 0 else rest.strip()
            if not description:
                continue

            # Peek at next annotation lines for From:/To: direction hints
            is_credit: Optional[bool] = None
            for j in range(i + 1, min(i + 5, len(lines))):
                nl = lines[j]
                if _DATE_RE.match(nl):
                    break
                if re.match(r"^From:", nl, re.IGNORECASE):
                    is_credit = True
                    break
                if re.match(r"^To:", nl, re.IGNORECASE):
                    is_credit = False
                    break

            # Keyword fallback
            if is_credit is None:
                if re.match(
                    r"^(Transfer from|Payment from|Received from|Top-up|Cashback)",
                    description, re.IGNORECASE
                ):
                    is_credit = True
                elif re.match(
                    r"^(Transfer to|Payment to|To )",
                    description, re.IGNORECASE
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
                "isCredit":    is_credit,
                "category":    categorize(description, is_credit),
                "balance":     balance,
            })

        return transactions

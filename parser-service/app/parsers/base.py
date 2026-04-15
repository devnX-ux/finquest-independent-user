"""
Base parser contract.

Every concrete parser must:
  • Implement can_handle(pdf_path) — O(1) heuristic using first-page text.
  • Implement parse(pdf_path)      — Return the canonical dict below.

Canonical output schema
-----------------------
{
    "bankName":      str,
    "accountHolder": str,
    "periodStart":   "YYYY-MM-DD" | "",
    "periodEnd":     "YYYY-MM-DD" | "",
    "currency":      str,          # e.g. "EUR"
    "transactions": [
        {
            "date":        "YYYY-MM-DD",
            "description": str,
            "amount":      float,   # always positive
            "isCredit":    bool,
            "category":    str,     # from VALID_CATEGORIES
            "balance":     float | None,
        },
        ...
    ],
    "source": str,   # parser name tag — used for debugging
}
"""

import logging
from abc import ABC, abstractmethod
from typing import Optional

import pdfplumber

logger = logging.getLogger(__name__)


class BaseParser(ABC):
    # ── Public contract ───────────────────────────────────────────

    def can_handle(self, pdf_path: str) -> bool:
        """
        Quick heuristic: read first 2 pages and call _detect().
        Returning False skips this parser entirely in the pipeline.
        """
        try:
            text = self._raw_text(pdf_path, max_pages=2)
            return self._detect(text)
        except Exception as exc:
            logger.debug("%s.can_handle error: %s", type(self).__name__, exc)
            return False

    @abstractmethod
    def parse(self, pdf_path: str) -> dict:
        """Parse and return the canonical dict (see module docstring)."""
        ...

    # ── Helpers ───────────────────────────────────────────────────

    def _detect(self, text: str) -> bool:
        """Override to gate on bank-specific text.  Default: always try."""
        return True

    def _raw_text(self, pdf_path: str, max_pages: Optional[int] = None) -> str:
        """Extract raw text from the PDF using pdfplumber."""
        parts: list[str] = []
        with pdfplumber.open(pdf_path) as pdf:
            pages = pdf.pages[:max_pages] if max_pages else pdf.pages
            for page in pages:
                t = page.extract_text(x_tolerance=3, y_tolerance=3) or ""
                parts.append(t)
        return "\n".join(parts)

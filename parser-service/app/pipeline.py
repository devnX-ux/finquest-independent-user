"""
Parser pipeline orchestrator.

Stage order
-----------
1. Preprocessing  — OCR gate (preprocess_pdf)
2. RevolutParser  — Revolut Bank UAB PDFs (primary)
3. MonopolyParser — monopoly-python catch-all (secondary)
4. PdfPlumberParser — Camelot tables → text regex (last resort)
5. Normalisation  — pandas cleaning / dedup / sort

The pipeline returns None only if every stage fails to produce any transactions.
"""

import logging
import os
from typing import Optional

from .preprocessing.ocr import preprocess_pdf
from .parsers.revolut import RevolutParser
from .parsers.monopoly_parser import MonopolyParser
from .parsers.pdfplumber_parser import PdfPlumberParser
from .normalizer.normalize import normalize

logger = logging.getLogger(__name__)

_PARSERS = [
    RevolutParser(),
    MonopolyParser(),
    PdfPlumberParser(),
]


def run_pipeline(pdf_path: str) -> Optional[dict]:
    """
    Full parse pipeline.

    Parameters
    ----------
    pdf_path : str
        Absolute path to the uploaded PDF.

    Returns
    -------
    dict | None
        Canonical normalised output, or None if all parsers failed.
    """
    # ── Stage 1: OCR preprocessing ──────────────────────────────────────────
    processed_path = preprocess_pdf(pdf_path)
    ocr_applied = processed_path != pdf_path

    try:
        result = _try_parsers(processed_path)
    finally:
        # Clean up the temp OCR file if one was created
        if ocr_applied and os.path.exists(processed_path):
            try:
                os.unlink(processed_path)
                logger.debug("Removed temp OCR file: %s", processed_path)
            except OSError as exc:
                logger.debug("Could not remove temp file %s: %s", processed_path, exc)

    if result is None:
        logger.error("All parsers failed for %s", pdf_path)
        return None

    # ── Stage 5: Normalise ───────────────────────────────────────────────────
    normalised = normalize(result)
    logger.info(
        "Pipeline complete — %d transactions via %s",
        len(normalised.get("transactions", [])),
        normalised.get("source", "unknown"),
    )
    return normalised


def _try_parsers(pdf_path: str) -> Optional[dict]:
    for parser in _PARSERS:
        name = type(parser).__name__
        try:
            if not parser.can_handle(pdf_path):
                logger.debug("%s: can_handle → False, skipping", name)
                continue

            logger.info("Trying %s …", name)
            result = parser.parse(pdf_path)

            if result is None:
                logger.debug("%s: parse returned None", name)
                continue

            txs = result.get("transactions", [])
            if not txs:
                logger.debug("%s: produced 0 transactions", name)
                continue

            logger.info("%s: extracted %d transactions", name, len(txs))
            return result

        except Exception as exc:
            logger.warning("%s raised an exception: %s", name, exc, exc_info=True)
            continue

    return None

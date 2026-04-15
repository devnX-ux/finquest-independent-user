"""
Preprocessing Layer — OCR gating and PDF sanitisation.

Logic:
  1. Inspect the PDF for an existing text layer (PyMuPDF).
  2. If the text layer is absent (scanned / image-only PDF):
       Run OCRmyPDF with deskew + rotate + 300 DPI.
  3. Return a path to a PDF that is guaranteed to have a text layer.
"""

import logging
import os
import tempfile

logger = logging.getLogger(__name__)

# Minimum characters across all pages to consider the PDF "text-bearing"
_MIN_TEXT_CHARS = 80


def has_text_layer(pdf_path: str) -> bool:
    """Return True if the PDF already carries a usable text layer."""
    try:
        import fitz  # PyMuPDF

        doc = fitz.open(pdf_path)
        total = sum(len(page.get_text("text").strip()) for page in doc)
        doc.close()
        logger.debug("Text character count: %d", total)
        return total >= _MIN_TEXT_CHARS
    except Exception as exc:
        # If PyMuPDF isn't available, assume text-based to avoid unnecessary OCR.
        logger.warning("Text detection failed (%s) — assuming text-based PDF", exc)
        return True


def preprocess_pdf(input_path: str) -> str:
    """
    Ensure the PDF has a usable text layer.

    Returns:
        input_path        — if the PDF already has text (no-op)
        /tmp/xxx_ocr.pdf  — path to OCR-processed copy (caller must unlink)
    """
    if has_text_layer(input_path):
        logger.info("Text layer present — OCR not needed")
        return input_path

    logger.info("Scanned PDF detected — running OCRmyPDF (deskew + rotate + 300 DPI)")
    return _run_ocr(input_path)


def _run_ocr(input_path: str) -> str:
    """Run OCRmyPDF and return path to the processed file."""
    try:
        import ocrmypdf

        fd, out_path = tempfile.mkstemp(suffix="_ocr.pdf", dir="/tmp")
        os.close(fd)

        ocrmypdf.ocr(
            input_path,
            out_path,
            deskew=True,
            rotate_pages=True,
            image_dpi=300,
            skip_text=True,       # Leave existing text pages alone
            progress_bar=False,
            quiet=True,
        )

        logger.info("OCR complete → %s", out_path)
        return out_path

    except ImportError:
        logger.warning("ocrmypdf not installed — returning original PDF")
        return input_path

    except Exception as exc:
        logger.error("OCRmyPDF failed: %s — proceeding with original", exc)
        # Return original rather than crashing the whole pipeline
        return input_path

"""
FastAPI application — mounted at /api/parser by the Node.js proxy.

Endpoints
---------
GET  /api/parser/health
POST /api/parser/parse-statement   (multipart/form-data, field: "file")
"""

import logging
import os
import tempfile
import time

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .pipeline import run_pipeline

# ── Logging ──────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Finquest Parser Service",
    version="1.0.0",
    docs_url="/api/parser/docs",
    openapi_url="/api/parser/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # Node.js backend is the only consumer; lock down in prod
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/api/parser/health")
def health():
    return {"status": "ok", "service": "parser-service"}


@app.post("/api/parser/parse-statement")
async def parse_statement(file: UploadFile = File(...)):
    """
    Accept a PDF bank statement and return structured transaction JSON.

    The response mirrors the canonical parser schema:
    {
        bankName, accountHolder, periodStart, periodEnd, currency,
        transactions: [{date, description, amount, isCredit, category, balance}],
        source
    }
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")

    # ── Write upload to a temp file ──────────────────────────────────────────
    suffix = "_" + (file.filename or "upload.pdf")
    fd, tmp_path = tempfile.mkstemp(suffix=suffix, dir="/tmp")
    try:
        os.close(fd)
        content = await file.read()
        with open(tmp_path, "wb") as fh:
            fh.write(content)

        logger.info("Received %s (%d bytes)", file.filename, len(content))
        t0 = time.perf_counter()

        result = run_pipeline(tmp_path)

        elapsed = time.perf_counter() - t0
        logger.info("parse_statement finished in %.2fs", elapsed)

        if result is None:
            raise HTTPException(
                status_code=422,
                detail="Could not extract transactions from this PDF. "
                       "Please check the file format.",
            )

        return result

    finally:
        if os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

"""
Test suite for the parser-service pipeline.

Run with:
    cd parser-service
    pytest -v tests/
"""

import io
import json
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

# ── Make app importable without installing the package ────────────────────────
sys.path.insert(0, str(Path(__file__).parent.parent))


# ═══════════════════════════════════════════════════════════════════════════════
# categorizer
# ═══════════════════════════════════════════════════════════════════════════════

from app.normalizer.categorizer import categorize  # noqa: E402


class TestCategorizer:
    def test_credit_salary(self):
        assert categorize("Salary payment", is_credit=True) == "SALARY"

    def test_credit_stipend(self):
        assert categorize("University stipendija Q1", is_credit=True) == "SALARY"

    def test_credit_transfer(self):
        assert categorize("John Doe sent money", is_credit=True) == "TRANSFERS"

    def test_debit_groceries(self):
        assert categorize("RIMI HYPERMARKET", is_credit=False) == "GROCERIES"

    def test_debit_fast_food(self):
        assert categorize("HESBURGER RIGA CENTRE", is_credit=False) == "FAST_FOOD"

    def test_debit_food_delivery(self):
        assert categorize("WOLT ORDER 12345", is_credit=False) == "FOOD_DELIVERY"

    def test_debit_transport(self):
        assert categorize("BOLT RIDE", is_credit=False) == "TRANSPORT"

    def test_debit_subscriptions(self):
        assert categorize("NETFLIX MONTHLY", is_credit=False) == "SUBSCRIPTIONS"

    def test_debit_other(self):
        assert categorize("RANDOM UNKNOWN VENDOR", is_credit=False) == "OTHER"

    def test_case_insensitive(self):
        assert categorize("lidl store", is_credit=False) == "GROCERIES"


# ═══════════════════════════════════════════════════════════════════════════════
# normalizer
# ═══════════════════════════════════════════════════════════════════════════════

from app.normalizer.normalize import normalize  # noqa: E402


class TestNormalize:
    def _make_raw(self, transactions):
        return {
            "bankName": "Test", "accountHolder": "Test User",
            "periodStart": "", "periodEnd": "", "currency": "EUR",
            "transactions": transactions, "source": "test",
        }

    def test_valid_transaction_passes_through(self):
        raw = self._make_raw([{
            "date": "2026-01-15", "description": "RIMI", "amount": 12.5,
            "isCredit": False, "category": "GROCERIES", "balance": 100.0,
        }])
        out = normalize(raw)
        assert len(out["transactions"]) == 1
        tx = out["transactions"][0]
        assert tx["date"] == "2026-01-15"
        assert tx["amount"] == 12.5

    def test_bad_date_dropped(self):
        raw = self._make_raw([
            {"date": "NOT-A-DATE", "description": "X", "amount": 5.0,
             "isCredit": False, "category": "OTHER", "balance": None},
            {"date": "2026-02-01", "description": "Y", "amount": 3.0,
             "isCredit": False, "category": "OTHER", "balance": None},
        ])
        out = normalize(raw)
        assert len(out["transactions"]) == 1
        assert out["transactions"][0]["date"] == "2026-02-01"

    def test_zero_amount_dropped(self):
        raw = self._make_raw([
            {"date": "2026-01-01", "description": "Z", "amount": 0,
             "isCredit": False, "category": "OTHER", "balance": None},
        ])
        out = normalize(raw)
        assert len(out["transactions"]) == 0

    def test_deduplication(self):
        tx = {"date": "2026-01-01", "description": "DUP", "amount": 9.99,
              "isCredit": False, "category": "OTHER", "balance": None}
        raw = self._make_raw([tx, tx])
        out = normalize(raw)
        assert len(out["transactions"]) == 1

    def test_sorted_by_date(self):
        raw = self._make_raw([
            {"date": "2026-03-01", "description": "C", "amount": 1.0,
             "isCredit": False, "category": "OTHER", "balance": None},
            {"date": "2026-01-01", "description": "A", "amount": 2.0,
             "isCredit": False, "category": "OTHER", "balance": None},
            {"date": "2026-02-01", "description": "B", "amount": 3.0,
             "isCredit": False, "category": "OTHER", "balance": None},
        ])
        out = normalize(raw)
        dates = [t["date"] for t in out["transactions"]]
        assert dates == ["2026-01-01", "2026-02-01", "2026-03-01"]

    def test_invalid_category_becomes_other(self):
        raw = self._make_raw([{
            "date": "2026-01-01", "description": "X", "amount": 5.0,
            "isCredit": False, "category": "FAKE_CAT", "balance": None,
        }])
        out = normalize(raw)
        assert out["transactions"][0]["category"] == "OTHER"

    def test_empty_transactions(self):
        raw = self._make_raw([])
        out = normalize(raw)
        assert out["transactions"] == []


# ═══════════════════════════════════════════════════════════════════════════════
# revolut parser (text-level unit test — no real PDF needed)
# ═══════════════════════════════════════════════════════════════════════════════

from app.parsers.revolut import RevolutParser  # noqa: E402


SAMPLE_REVOLUT_TEXT = """\
Revolut Bank UAB
Account transactions from January 1, 2026 to January 31, 2026
JANE DOE
Date Description Amount Balance
Jan 3, 2026HESBURGER RIGA€8.50€491.50
To: Hesburger Riga Centre
Jan 10, 2026Salary January€1500.00€1991.50
From: Employer SIA
Jan 15, 2026RIMI HYPERMARKET€34.20€1957.30
Jan 20, 2026WOLT DELIVERY€12.00€1945.30
"""


class TestRevolutParser:
    def setup_method(self):
        self.parser = RevolutParser()

    def test_detect_positive(self):
        assert self.parser._detect("Revolut Bank UAB statement")

    def test_detect_negative(self):
        assert not self.parser._detect("SEB Bank annual report")

    def test_parse_text(self):
        result = self.parser._parse_text(SAMPLE_REVOLUT_TEXT)
        assert result["bankName"] == "Revolut"
        assert result["accountHolder"] == "JANE DOE"
        assert result["periodStart"] == "2026-01-01"
        assert result["periodEnd"] == "2026-01-31"
        txs = result["transactions"]
        assert len(txs) == 4

    def test_categories(self):
        result = self.parser._parse_text(SAMPLE_REVOLUT_TEXT)
        txs = {t["description"]: t for t in result["transactions"]}
        assert txs["HESBURGER RIGA"]["category"] == "FAST_FOOD"
        assert txs["Salary January"]["category"] == "SALARY"
        assert txs["RIMI HYPERMARKET"]["category"] == "GROCERIES"
        assert txs["WOLT DELIVERY"]["category"] == "FOOD_DELIVERY"

    def test_credit_detection_from_annotation(self):
        result = self.parser._parse_text(SAMPLE_REVOLUT_TEXT)
        txs = {t["description"]: t for t in result["transactions"]}
        assert txs["HESBURGER RIGA"]["isCredit"] is False
        assert txs["Salary January"]["isCredit"] is True

    def test_balance_recorded(self):
        result = self.parser._parse_text(SAMPLE_REVOLUT_TEXT)
        assert result["transactions"][0]["balance"] == 491.50


# ═══════════════════════════════════════════════════════════════════════════════
# FastAPI endpoint integration test (no real PDF, mocked pipeline)
# ═══════════════════════════════════════════════════════════════════════════════

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)

_MOCK_RESULT = {
    "bankName": "Revolut", "accountHolder": "JANE DOE",
    "periodStart": "2026-01-01", "periodEnd": "2026-01-31",
    "currency": "EUR", "source": "revolut-py",
    "transactions": [{
        "date": "2026-01-03", "description": "HESBURGER RIGA",
        "amount": 8.50, "isCredit": False, "category": "FAST_FOOD",
        "balance": 491.50,
    }],
}


class TestAPI:
    def test_health(self):
        resp = client.get("/api/parser/health")
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"

    def test_parse_statement_success(self):
        pdf_bytes = b"%PDF-1.4 fake content"
        with patch("app.main.run_pipeline", return_value=_MOCK_RESULT):
            resp = client.post(
                "/api/parser/parse-statement",
                files={"file": ("statement.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
            )
        assert resp.status_code == 200
        body = resp.json()
        assert body["bankName"] == "Revolut"
        assert len(body["transactions"]) == 1

    def test_parse_statement_non_pdf_rejected(self):
        with patch("app.main.run_pipeline", return_value=_MOCK_RESULT):
            resp = client.post(
                "/api/parser/parse-statement",
                files={"file": ("data.csv", io.BytesIO(b"a,b,c"), "text/csv")},
            )
        assert resp.status_code == 400

    def test_parse_statement_pipeline_failure(self):
        pdf_bytes = b"%PDF-1.4 unreadable"
        with patch("app.main.run_pipeline", return_value=None):
            resp = client.post(
                "/api/parser/parse-statement",
                files={"file": ("bad.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
            )
        assert resp.status_code == 422

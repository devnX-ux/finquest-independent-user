"""
Pandas normalisation layer.

Guarantees:
  • Dates are valid ISO-8601 (YYYY-MM-DD); bad rows are dropped.
  • Amounts are positive floats; zero-amount rows are dropped.
  • isCredit is a Python bool.
  • balance is float | None.
  • Duplicate rows (same date + description + amount) are dropped.
  • Rows are sorted ascending by date, then by original order within each date.
"""

import logging
from typing import Any

import pandas as pd

logger = logging.getLogger(__name__)

_REQUIRED_COLS = {"date", "description", "amount", "isCredit", "category"}
_VALID_CATS = {
    "GROCERIES", "FOOD_DELIVERY", "FAST_FOOD", "COFFEE_SHOPS", "CONVENIENCE",
    "RESTAURANTS", "SUBSCRIPTIONS", "TRANSPORT", "SHOPPING", "UTILITIES",
    "RENT", "ENTERTAINMENT", "HEALTHCARE", "TRANSFERS", "SALARY", "OTHER",
}


def normalize(raw_output: dict) -> dict:
    """
    Accept the canonical parser dict and return a cleaned copy.

    Modifies only the 'transactions' list.  All other top-level keys are
    passed through unchanged.
    """
    transactions = raw_output.get("transactions", [])

    if not transactions:
        return {**raw_output, "transactions": []}

    df = pd.DataFrame(transactions)

    # ── Ensure required columns exist ───────────────────────────────────────
    for col in _REQUIRED_COLS:
        if col not in df.columns:
            df[col] = None

    # ── Coerce date ──────────────────────────────────────────────────────────
    df["date"] = pd.to_datetime(df["date"], format="%Y-%m-%d", errors="coerce")
    before = len(df)
    df = df.dropna(subset=["date"])
    dropped = before - len(df)
    if dropped:
        logger.warning("Dropped %d rows with unparseable dates", dropped)

    # ── Coerce amount ────────────────────────────────────────────────────────
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce").abs()
    df = df.dropna(subset=["amount"])
    df = df[df["amount"] > 0]

    # ── Coerce isCredit ──────────────────────────────────────────────────────
    df["isCredit"] = df["isCredit"].astype(bool)

    # ── Coerce balance ───────────────────────────────────────────────────────
    if "balance" in df.columns:
        df["balance"] = pd.to_numeric(df["balance"], errors="coerce")
    else:
        df["balance"] = None

    # ── Sanitise description ─────────────────────────────────────────────────
    df["description"] = df["description"].fillna("").astype(str).str.strip()

    # ── Sanitise category ────────────────────────────────────────────────────
    df["category"] = df["category"].where(df["category"].isin(_VALID_CATS), "OTHER")

    # ── Deduplicate ──────────────────────────────────────────────────────────
    df = df.drop_duplicates(subset=["date", "description", "amount"], keep="first")

    # ── Sort ─────────────────────────────────────────────────────────────────
    df = df.sort_values("date", kind="stable").reset_index(drop=True)

    # ── Serialise back to plain dicts ────────────────────────────────────────
    records: list[dict[str, Any]] = []
    for _, row in df.iterrows():
        balance_val = row["balance"]
        records.append({
            "date":        row["date"].strftime("%Y-%m-%d"),
            "description": str(row["description"]),
            "amount":      float(row["amount"]),
            "isCredit":    bool(row["isCredit"]),
            "category":    str(row["category"]),
            "balance":     float(balance_val) if pd.notna(balance_val) else None,
        })

    return {**raw_output, "transactions": records}

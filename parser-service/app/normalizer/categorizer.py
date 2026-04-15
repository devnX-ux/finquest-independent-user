"""
Rule-based transaction categoriser.

Mirrors parsers/revolut.js::categorize() exactly so JS and Python
produce identical categories for the same description.
"""

import re
from typing import Tuple

# (category, regex_pattern) — evaluated top-to-bottom, first match wins.
# Patterns are intentionally identical to the JS version.
_RULES: Tuple[Tuple[str, str], ...] = (
    ("GROCERIES",     r"rimi|maxima|lidl|iki|prisma|spar|top!\s|barbora|biedronka"),
    ("FOOD_DELIVERY", r"wolt|bolt food|foodora|glovo|uber eats"),
    ("FAST_FOOD",     r"hesburger|mcdonalds|mcdonald|kfc|burger king|burger|subway|five guys|taco bell"),
    ("COFFEE_SHOPS",  r"starbucks|costa coffee|coffee inn|caffeine"),
    ("CONVENIENCE",   r"narvesen|r-kiosk|r kiosk|7-eleven|711"),
    ("RESTAURANTS",   r"pizza|sushi|cafe|restaurant|coffee|lido|vapiano|itsu|pret"),
    ("SUBSCRIPTIONS", r"netflix|spotify|apple|google play|amazon prime|subscri|adobe|youtube|hbo"),
    ("TRANSPORT",     r"bolt\b|uber\b|lyft|taxi|parking|fuel|petrol|circle k"),
    ("SHOPPING",      r"temu|zara|h&m|new yorker|reserved|vero moda|primark|shop|store|mall"),
    ("UTILITIES",     r"lmt|tele2|bite|elisa|elektrum|tet\b|internet|phone|mobile|telefons"),
    ("RENT",          r"rent|housing"),
    ("ENTERTAINMENT", r"gym|sport|fitness|swimming|swim|isic"),
    ("HEALTHCARE",    r"aptieka|pharmacy|doctor|ars\b|medical|health|clinic|dentist"),
    ("TRANSFERS",     r"transfer to|transfer from|payment to|payment from|revolut"),
)

_COMPILED_RULES = [(cat, re.compile(pat, re.IGNORECASE)) for cat, pat in _RULES]

_SALARY_RE = re.compile(
    r"salary|stipendija|stipend|payroll|wage|university|universit|univer",
    re.IGNORECASE,
)


def categorize(description: str, is_credit: bool) -> str:
    """
    Return the category string for a single transaction.

    is_credit=True  → SALARY or TRANSFERS
    is_credit=False → matched category or OTHER
    """
    if is_credit:
        return "SALARY" if _SALARY_RE.search(description) else "TRANSFERS"

    for category, pattern in _COMPILED_RULES:
        if pattern.search(description):
            return category

    return "OTHER"

"""Exam prices shared with the enrollment portal."""
import json
import re
from pathlib import Path

FEES = json.loads((Path(__file__).resolve().parents[1] / "lib/exam-fees.json").read_text())


def fee_for_grade(grade):
    text = str(grade).strip().lower()
    if text == "in" or re.search(r"\binitial\b", text):
        return FEES["Initial"]
    match = re.search(r"\bgrade\s*([1-8])\b", text) or re.fullmatch(r"([1-8])", text)
    return FEES[f"Grade {match[1]}"] if match else 0

"""Synthetic joins only, independent of any live V1 checkout."""

import hashlib
import json
import unittest
from copy import deepcopy
from pathlib import Path
from zipfile import ZipFile

from docs.specs.B2_source_keys import source_keys


class H2Keys(unittest.TestCase):
    def setUp(self):
        path = (
            Path(__file__).resolve().parents[1]
            / "docs/reviews/B2/H2-V1-20261212-01-draft.2.zip"
        )
        self.assertEqual(
            hashlib.sha256(path.read_bytes()).hexdigest(),
            "948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26",
        )
        with ZipFile(path) as z:
            sample = json.loads(z.read("sample.json"))
        self.t = {
            k: [dict(zip(v["header"], r, strict=True)) for r in v["rows"]]
            for k, v in sample["tables"].items()
        }

    def test_snapshot(self):
        before = deepcopy(self.t)
        keys = source_keys(self.t)
        self.assertEqual(keys["repair_fault"], {"REP-01": "F-01", "REP-02": None})
        self.assertEqual(keys["request"]["S-A", "CREATE_REPAIR", "report-1"], "REP-01")
        self.assertEqual(keys["event"]["reading", "INTERNAL", "E-5"], ("L-5", "S-A"))
        self.assertEqual(keys["reading"]["L-5",]["previous"], "125.000")
        self.assertIsNone(keys["reading"]["L-1",]["previous"])
        self.assertEqual(
            keys["answer"],
            {("SUB-1", "FORM-1", 1, "Q-1"): None, ("SUB-1", "FORM-1", 1, "Q-2"): "0"},
        )
        self.assertEqual(self.t, before)
        self.assertEqual(source_keys({k: v[::-1] for k, v in self.t.items()}), keys)

    def test_conflicting_targets(self):
        for table, fields, code in [
            ("repair", {"fault_id": "f-01"}, "UNKNOWN_FAULT"),
            ("request", {"asset_id": "PT-02"}, "REQUEST_TARGET"),
            ("request", {"site_id": "S-B"}, "REQUEST_TARGET"),
            ("request", {"operation": "CLOSE"}, "REQUEST_TARGET"),
            ("request", {"repair_id": "REP-02"}, "DUPLICATE_KEY"),
            ("request", {"request_key": "report-2"}, "DUPLICATE_KEY"),
            ("submission", {"form_version": 2}, "UNKNOWN_FORM"),
            ("reading", {"asset_id": "missing"}, "SITE_AT_EVENT"),
        ]:
            t = deepcopy(self.t)
            t[table][0].update(fields)
            with self.subTest(fields=fields), self.assertRaisesRegex(ValueError, code):
                source_keys(t)

    def test_source_namespace(self):
        t = self.t
        t["submission"][0]["source_key"] = "E-1"
        r = t["reading"][1]
        r.update(source_key="E-1", source="CHECKLIST")
        self.assertEqual(len(source_keys(t)["event"]), 6)
        r["source"] = "INTERNAL"
        with self.assertRaisesRegex(ValueError, "DUPLICATE_KEY"):
            source_keys(t)

    def test_versioned_questions(self):
        t = self.t
        t["question"].append(dict(t["question"][0], form_version=2))
        t["submission"][0]["form_version"] = 2
        with self.assertRaisesRegex(ValueError, "ORPHAN_ANSWER"):
            source_keys(t)
        t["answer"].pop()
        self.assertIn(("SUB-1", "FORM-1", 2, "Q-1"), source_keys(t)["answer"])
        t["answer"].clear()
        with self.assertRaisesRegex(ValueError, "MISSING_ANSWER"):
            source_keys(t)

    def test_assignment_at_submission(self):
        t = self.t
        sub = t["submission"][0]
        sub["at"] = "2026-01-03T00:00:00+07:00"
        with self.assertRaisesRegex(ValueError, "SITE_AT_EVENT"):
            source_keys(t)
        sub["site_id"] = "S-B"
        self.assertEqual(
            source_keys(t)["event"]["submission", "INTERNAL", "E-6"], ("SUB-1", "S-B")
        )
        t["assignment"].append(dict(t["assignment"][-1]))
        with self.assertRaisesRegex(ValueError, "SITE_AT_EVENT"):
            source_keys(t)

    def test_duplicate_keys(self):
        for name in ("fault", "reading", "question", "submission", "answer", "request"):
            t = deepcopy(self.t)
            t[name].append(dict(t[name][0]))
            with (
                self.subTest(table=name),
                self.assertRaisesRegex(ValueError, "DUPLICATE_KEY"),
            ):
                source_keys(t)

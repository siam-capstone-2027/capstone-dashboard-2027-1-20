import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from generate_dataset import CONDITIONS, MEDICINES, export_sample, generate  # noqa: E402


class DatasetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.db = Path(cls.tmp.name) / "patients.sqlite3"
        cls.summary = generate(cls.db, count=2000, seed=20271220)
        cls.con = sqlite3.connect(cls.db)
        cls.con.row_factory = sqlite3.Row

    @classmethod
    def tearDownClass(cls):
        cls.con.close()
        cls.tmp.cleanup()

    def test_counts_and_integrity(self):
        self.assertEqual(self.summary["counts"]["patients"], 2000)
        self.assertEqual(self.summary["counts"]["relatives"], 2000)
        self.assertEqual(self.con.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        self.assertEqual(self.con.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_realistic_names_and_no_placeholders(self):
        names = []
        for table in ("patients", "doctors", "caregivers", "relatives"):
            names += [r[0] for r in self.con.execute(f"SELECT name FROM {table}")]
        joined = " ".join(names)
        for placeholder in ("Patient A", "Medicine A", "Family Contact", "Sample Person", "Test Patient"):
            self.assertNotIn(placeholder, joined)
        self.assertTrue(all(name.startswith("Dr. ") for name in
                            [r[0] for r in self.con.execute("SELECT name FROM doctors")]))
        # Broad Bangladeshi name diversity, not one repeated template.
        self.assertGreater(len(set(names)), 1000)
        for name in names:
            clean = name.replace("Dr. ", "")
            parts = clean.split()
            self.assertLessEqual(len(parts), 4, name)
            self.assertFalse(any(a == b for a, b in zip(parts, parts[1:])), name)

    def test_medications_match_conditions_and_schedules(self):
        by_name = {m[0]: m for m in MEDICINES}
        rows = self.con.execute("""
            SELECT p.condition_mask, m.medicine, m.schedule, m.schedule_label, m.instruction
            FROM medications m JOIN patients p ON p.id=m.patient_id""").fetchall()
        self.assertTrue(rows)
        for mask, medicine, schedule, label, instruction in rows:
            spec = by_name[medicine]
            if medicine == "Vitamin D3" and mask == 0:
                continue
            self.assertTrue(any(mask & (1 << j) for j in spec[3]), medicine)
            self.assertEqual(schedule, spec[4], medicine)
            self.assertEqual(label, spec[5], medicine)
            self.assertEqual(instruction, spec[6], medicine)

    def test_sample_export(self):
        sample = export_sample(self.db, self.summary, limit=10)
        self.assertEqual(sample["integrity_check"], "ok")
        self.assertEqual(len(sample["patients"]), 10)
        self.assertTrue(all(p["simulated"] for p in sample["patients"]))
        self.assertTrue(all(p["doctor_name"].startswith("Dr. ") for p in sample["patients"]))


if __name__ == "__main__":
    unittest.main()

"""Offline phase 1 reference tests. Run with python3 tests/phase1.py.

This file reads only the two trusted synthetic XLSX packages. No application
rule code, spreadsheet engine, third-party dependencies or network access.
"""
from decimal import Decimal as D, ROUND_HALF_UP
from hashlib import sha256
import os
from pathlib import Path
from posixpath import normpath
import unittest
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
FILES = ROOT / "fixtures"
CEO = ("Summary Dashboard", *(f"CEO Q{q} 2026" for q in range(1, 5)), "Instructions")
INTEGRATED = (
    "Guide", "Dashboard", "Dept_Gap_Matrix", "Measurement_Gaps", "SP_Matrix",
    "CEO_Scorecard", "BC_Scorecard", "Quarterly_Return", "Ratings_Log",
    "Narrative_Log", "Indicator_Register", "Contract_Map", "Error_Log",
    "Source_Log", "Settings", "Calc", "Q3_Training_Detail", "September_Ministry",
)
# Critical anchor cells make a mislabeled, truncated or title-only sheet fail.
ANCHORS = {
    "Instructions": ("B3", "C4"), "Summary Dashboard": ("B4", "K4", "F10", "A34"),
    **{s: ("A7", "O7", "G9", "M9", "N9", "D65") for s in CEO[1:5]},
    "Guide": ("A4", "B6"), "Settings": ("B4", "B5", "B6", "B7", "I11"),
    "Indicator_Register": ("A4", "Z4", "A5", "R5", "Z5"),
    "Contract_Map": ("A4", "M4", "I5", "A79", "E91"),
    "Quarterly_Return": ("A4", "V4", "G5", "S4", "U5", "V5"),
    "Calc": ("A4", "AT4", "H5", "AR5", "AT5"),
    "Ratings_Log": ("A4", "T4", "M5", "P5", "T5"),
    "CEO_Scorecard": ("B4", "G12", "S15", "S17"),
    "BC_Scorecard": ("B4", "G12", "S15", "S17"),
    "SP_Matrix": ("A6", "Z6", "P7", "Q7", "T7"),
    "Dashboard": ("H11", "I11", "E20", "L20", "A26", "A35", "A64"),
    "Dept_Gap_Matrix": ("A4", "K4", "A5", "J5"),
    "Measurement_Gaps": ("A4", "M4", "I5", "L5"),
    "Error_Log": ("A4", "J4", "F5", "I5"),
    "Source_Log": ("A4", "H4", "F5", "F6", "B31", "D32"),
    "Narrative_Log": ("A4", "O4", "I5", "O5"),
    "Q3_Training_Detail": ("A5", "G5", "D24", "F24", "F28"),
    "September_Ministry": ("A6", "G6", "G15", "A20", "A21", "A28"),
}
SHEET_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def data_values(node):
    """Concatenate XML cell runs, including rich-text content."""
    return "".join(c.text or "" for c in node.iter(SHEET_NS + "t"))


class Sheet:
    def __init__(self, node, strings):
        self.values = {}
        self.formulas = {}
        for cell in node.iter(SHEET_NS + "c"):
            key, kind = cell.get("r"), cell.get("t", "n")
            formula = cell.find(SHEET_NS + "f")
            if formula is not None:
                self.formulas[key] = formula.text or ""
            raw = cell.findtext(SHEET_NS + "v")
            if kind == "inlineStr":
                raw = data_values(cell)
            if kind == "e":
                raise ValueError(f"Formula error at {key}: {raw}")
            if raw in (None, ""):
                continue
            if kind == "s":
                raw = strings[int(raw)]
            # LibreOffice can serialize formula truth values as numeric 1/0.
            if kind in ("n", "b"):
                raw = D(raw)
            self.values[key] = raw

    def __getitem__(self, cell):
        return self.values.get(cell)


def read_xlsx(path):
    with ZipFile(path) as z:
        if z.testzip():
            raise ValueError(f"Bad CRC in {path.name}")
        if any("vbaproject" in k.lower() or k.startswith("xl/externalLinks/") for k in z.namelist()):
            raise ValueError(f"Unapproved linked or executable content in {path.name}")
        for name in z.namelist():
            if name.endswith(".rels"):
                if any(r.get("TargetMode") == "External" for r in ET.fromstring(z.read(name))):
                    raise ValueError(f"External relationship in {path.name}")
        relationships = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        targets = {r.get("Id"): normpath("xl/" + r.get("Target")) if not r.get("Target").startswith("/")
                   else r.get("Target")[1:] for r in relationships}
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            strings = [data_values(si) for si in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        book = {}
        for sheet in ET.fromstring(z.read("xl/workbook.xml")).iter(SHEET_NS + "sheet"):
            name = sheet.get("name")
            if name in book:
                raise ValueError(f"Repeated tab {name}")
            book[name] = Sheet(ET.fromstring(z.read(targets[sheet.get(RID)])), strings)
        return book


def band(target, actual, allowance, direction="Higher"):
    """Direction-adjusted comparison, independently specified by the QA oracle."""
    if actual is None or target is None:
        return None
    gap = (D(actual) - D(target)) * (1 if direction == "Higher" else -1)
    if direction == "Higher":
        if D(target) <= 0:
            return 4 if gap >= 0 else 2
        if D(actual) <= 0:
            return 1
    if gap < 0:
        return 3 if -gap <= D(allowance) else 2
    if D(target) <= 0:
        return 4
    return 4 + sum(gap >= D(target) * t for t in (D(".10"), D(".30")))


def six(value):
    return D(value).quantize(D(".000001"), rounding=ROUND_HALF_UP)


class ArithmeticReferences(unittest.TestCase):
    def test_boundary_ratings(self):
        for direction, target, allowance, values, ratings in [
            ("Higher", 100, 10, [-1, 0, 89, 90, 100, 110, 130], [1, 1, 2, 3, 4, 5, 6]),
            ("Lower", 100, 10, [111, 110, 100, 90, 70, 0], [2, 3, 4, 5, 6, 6]),
            ("Higher", 0, 2, [-1, 0, 1, 3], [2, 4, 4, 4]),
            ("Lower", 0, 2, [-1, 0, 1, 3], [4, 4, 3, 2]),
            ("Higher", -2, 2, [-3, -2, -1, None], [2, 4, 4, None]),
            ("Lower", -2, 2, [-3, -2, -1, 1], [4, 4, 3, 2]),
        ]:
            with self.subTest(direction=direction, target=target):
                self.assertEqual([band(target, x, allowance, direction) for x in values], ratings)
        self.assertEqual(band(100, "99.9999999", 0), 2)
        self.assertIsNone(band(None, 15, 0))
        self.assertIsNone(band(100, None, 0))
        self.assertEqual(band(".70", ".68", ".02"), 3)
        self.assertEqual(band(".70", ".68", D(".70") * D(".02")), 2)

    def test_weighted_basis_and_coverage(self):
        ratings = [(D(12), 5, True), (D(8), 3, False)]
        points = sum(w * r for w, r, _ in ratings)
        covered = sum(w for w, _, _ in ratings)
        measured = sum(w for w, _, has_actual in ratings if has_actual)
        self.assertEqual(points / 100, D(".84"))
        self.assertEqual(points / covered, D("4.20"))
        self.assertEqual(six(covered / 103), D("0.194175"))
        self.assertEqual(six(measured / 103), D("0.116505"))
        self.assertEqual(sum(w * r for w, r, m in ratings if m) / measured, 5)

    def test_incomplete_periods(self):
        flows = [100, None, 100, 100]
        historical_fy = band(400, sum(x for x in flows if x is not None), 40) if flows[-1] is not None else None
        self.assertEqual(historical_fy, 2)
        self.assertFalse(all(x is not None for x in flows))
        self.assertEqual(band(100, flows[2], D(40) / 4), 4)
        self.assertIsNone(band(85, [82, None][-1], 4))


class FictionalReferences(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ceo, cls.integrated = (read_xlsx(FILES / name) for name in ("ceo.xlsx", "integrated.xlsx"))

    def test_sheet_families(self):
        self.assertEqual(set(self.ceo), set(CEO))
        self.assertEqual(set(self.integrated), set(INTEGRATED))
        self.assertEqual(len(self.ceo) + len(self.integrated), 24)

    def test_workbook_identities(self):
        for name, book in [("ceo.xlsx", self.ceo), ("integrated.xlsx", self.integrated)]:
            print(f"{name}  {len(book)} sheets  sha256 {sha256((FILES / name).read_bytes()).hexdigest()}")
            self.assertGreater(sum(len(s.formulas) for s in book.values()), 0)

    def assertDecimal(self, got, expected, msg=""):
        self.assertIsInstance(got, D, msg)
        self.assertEqual(six(got), six(expected), msg)

    def test_tracker_direct_contributions(self):
        sheet = self.ceo["CEO Q2 2026"]
        self.assertEqual(sheet["J9"], 5)
        self.assertIsNone(sheet["L9"])
        self.assertIsNone(sheet["M9"])
        self.assertIn("M9", sheet.formulas)
        for q in range(1, 5):
            page = self.ceo[f"CEO Q{q} 2026"]
            total = D(0)
            for row in range(9, 16):
                weight, agreed = page[f"D{row}"], page[f"L{row}"]
                if agreed is None:
                    self.assertIsNone(page[f"M{row}"])
                else:
                    self.assertIn(agreed, range(1, 7))
                    contribution = weight * agreed / 100
                    self.assertDecimal(page[f"M{row}"], contribution, f"Q{q} row {row}")
                    total += contribution
            self.assertEqual(page["D65"], total or None)
            if q == 2:
                self.assertNotEqual(page["D65"], self.ceo["Summary Dashboard"]["F10"])
                self.assertNotEqual(total, self.ceo["Summary Dashboard"]["F10"])
                print(f"Tracker Q{q} reconstructed contribution = {total}")

    def test_reused_training_observation(self):
        reg = self.integrated["Indicator_Register"]
        obs = self.integrated["Quarterly_Return"]
        calc = self.integrated["Calc"]
        self.assertEqual(reg["A5"], "OP1.6")
        self.assertEqual(reg["A5"], obs["A5"])
        self.assertEqual([obs["F5"], obs["G5"]], [8, 12])
        self.assertEqual([reg["M5"], reg["N5"]], [10, 10])
        self.assertEqual(reg["L5"], 4)
        for target_cell, actual_cell, alv_cell, score_cell, periods, expected in [
            ("I5", "O5", "U5", "AA5", "F", 2),
            ("J5", "P5", "V5", "AB5", "G", 5),
            ("M5", "S5", "Y5", "AE5", "FG", 4),
        ]:
            actual = sum(obs[c + "5"] for c in periods)
            target = sum(reg[{"F": "M", "G": "N"}[c] + "5"] for c in periods)
            allowance = reg["L5"] * len(periods) / 4
            self.assertEqual(band(target, actual, allowance), expected)
            for cell, value in zip((target_cell, actual_cell, alv_cell, score_cell),
                                   (target, actual, allowance, expected)):
                self.assertDecimal(calc[cell], value, "Calc!" + cell)

    def test_diagnostic_cases(self):
        book = self.integrated
        self.assertEqual(book["September_Ministry"]["C15"], 85)
        self.assertEqual(book["September_Ministry"]["E15"], book["Quarterly_Return"]["G8"])
        self.assertEqual(book["September_Ministry"]["G15"], -5)
        self.assertEqual(book["Error_Log"]["J5"], "Open")
        self.assertEqual(book["Contract_Map"]["K7"], "Differs")
        self.assertEqual(book["Contract_Map"]["I15"], book["Contract_Map"]["I16"])
        self.assertEqual(book["Indicator_Register"]["Y11"], "Check")
        self.assertGreater(book["Indicator_Register"]["M11"], book["Indicator_Register"]["K11"])
        self.assertEqual(book["Quarterly_Return"]["M7"], "Pending")
        self.assertEqual(book["Quarterly_Return"]["U7"], "Verified")
        self.assertEqual(book["Q3_Training_Detail"]["F28"], "Unknown")
        self.assertEqual(book["Source_Log"]["F6"], "Duplicate")
        self.assertEqual(book["Measurement_Gaps"]["I5"], "Not measured")
        self.assertEqual(book["Measurement_Gaps"]["M5"], "Q4")
        self.assertEqual(book["SP_Matrix"]["Q7"], book["Calc"]["S5"])
        self.assertEqual(book["CEO_Scorecard"]["H17"], book["Quarterly_Return"]["G5"])
        self.assertEqual(book["BC_Scorecard"]["H18"], book["Calc"]["S5"])
        self.assertEqual(book["Dashboard"]["L22"], 5)
        self.assertEqual(book["Dashboard"]["E20"], 5)
        self.assertEqual(book["Dashboard"]["E21"], D(".57"))

    def test_board_points(self):
        summary = self.integrated["BC_Scorecard"]
        for cell, expected in (("C12", 103), ("D12", 20), ("E12", D(20) / 103),
                               ("F12", D(84) / 100), ("G12", D(84) / 20)):
            self.assertDecimal(summary[cell], expected, "BC_Scorecard!" + cell)

    def test_calc_grid_from_register_and_returns(self):
        reg, obs, calc = [self.integrated[name] for name in ("Indicator_Register", "Quarterly_Return", "Calc")]
        for row in range(5, 13):
            r = str(row)
            quarters = [obs[c + r] for c in "FGHI"]
            targets = [reg[c + r] for c in "MNOP"]
            annual = reg["K" + r]
            margin = reg["L" + r]
            if margin is None:
                margin = abs(annual) / 10
            is_flow = reg["F" + r] == "Sum"
            for idx, (tc, ac, lc, rc) in enumerate(zip("IJKLMN", "OPQRST", "UVWXYZ", ("AA", "AB", "AC", "AD", "AE", "AF"))):
                with self.subTest(id=reg["A" + r], period=idx):
                    if idx < 4:
                        target, actual, complete, count = targets[idx], quarters[idx], quarters[idx] is not None, 1
                    else:
                        count = 2 if idx == 4 else 4
                        target = annual if idx == 5 else sum(targets[:count]) if is_flow else targets[count - 1]
                        reported = [v for v in quarters[:count] if v is not None]
                        actual = (sum(reported) if is_flow else reported[-1]) if reported else None
                        complete = len(reported) == count if idx == 4 and is_flow else quarters[count - 1] is not None
                    alv = margin * count / 4 if is_flow else margin
                    rating = band(target, actual, alv, reg["G" + r]) if complete else None
                    for col, value in [(tc, target), (ac, actual), (lc, alv), (rc, rating)]:
                        self.assertIn(col + r, calc.formulas)
                        self.assertEqual(calc[col + r], value, "Calc!" + col + r)
                    if idx == 4:
                        status = ("Not reported" if actual is None else "Incomplete" if not complete else
                                  "Achieved" if rating >= 4 else "Within ALV" if rating == 3 else "Off-track")
                        self.assertEqual(calc["AM" + r], status)
                        self.assertEqual(obs["K" + r], status)

    def test_each_rating_and_coverage(self):
        scores, lines = self.integrated["Ratings_Log"], self.integrated["Contract_Map"]
        reg = self.integrated["Indicator_Register"]
        calc = self.integrated["Calc"]
        refs = {reg[f"A{r}"]: str(r) for r in range(5, 13)}
        cases = [("CEO", "Q1", 5, 7), ("CEO", "Q2", 12, 7), ("CEO", "Q3", 19, 7),
                 ("CEO", "Q4", 26, 7), ("BC", "H1", 33, 6), ("BC", "FY", 39, 6)]
        for idx, (contract, period, first, count) in enumerate(cases):
            points = rated = total = D(0)
            for offset in range(count):
                r = str(first + offset)
                line = str((5 if contract == "CEO" else 12) + offset)
                weight = lines["F" + line]
                with self.subTest(contract=contract, period=period, line=line):
                    self.assertEqual(scores["B" + r], contract)
                    self.assertEqual(scores["C" + r], period)
                    self.assertEqual(scores["F" + r], lines["I" + line])
                    self.assertEqual(scores["H" + r], weight)
                    key = refs[scores["F" + r]]
                    system = calc[("AA", "AB", "AC", "AD", "AE", "AF")[idx] + key]
                    self.assertEqual(scores["I" + r], system)
                    source_values = [(scores[c + r], src) for c, src in zip("LKJI", ("Agreed", "Consultant", "Self", "System (provisional)"))]
                    final, basis = next((item for item in source_values if item[0] is not None), (None, "Not rated"))
                    self.assertEqual(scores["N" + r], basis)
                    self.assertEqual(scores["M" + r], final)
                    own = scores["J" + r]
                    flag = own is not None and system is not None and abs(own - system) >= 2
                    self.assertEqual(scores["Q" + r], "Review" if flag else None)
                    self.assertEqual(scores["P" + r], weight if final else 0)
                    self.assertEqual(scores["O" + r], weight * final / 100 if final else None)
                    total += weight
                    if final is not None:
                        points += weight * final
                        rated += weight
            self.assertEqual(total, 100 if contract == "CEO" else 103)
            if period in ("Q2", "H1"):
                summary = self.integrated[contract + "_Scorecard"]
                for cell, expected in (("C12", total), ("D12", rated), ("E12", rated / total),
                                       ("F12", points / 100), ("G12", points / rated)):
                    self.assertDecimal(summary[cell], expected, contract + "_Scorecard!" + cell)
        self.assertEqual(scores["N12"], "Self")
        self.assertEqual(scores["M12"], 5)
        self.assertEqual(scores["Q15"], "Review")

    @unittest.skipUnless(os.environ.get("RECALCULATE_FIXTURES") == "1", "set RECALCULATE_FIXTURES=1 to compare LibreOffice caches")
    def test_recalculate_reference_files(self):
        """Do not use this option for user uploads, only the committed synthetic fixtures."""
        import subprocess
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as tmp:
            destination = Path(tmp)
            files = {"ceo.xlsx": self.ceo, "integrated.xlsx": self.integrated}
            subprocess.run(["soffice", "-env:UserInstallation=" + (destination / "profile").as_uri(),
                            "--headless", "--convert-to", "xlsx", "--outdir", tmp,
                            *(str(FILES / name) for name in files)], check=True, timeout=90)
            for name, source in files.items():
                output = read_xlsx(destination / name)
                count = 0
                for title, sheet in source.items():
                    for addr in sheet.formulas:
                        left, right = sheet[addr], output[title][addr]
                        count += 1
                        with self.subTest(sheet=title, cell=addr):
                            if isinstance(left, D):
                                self.assertDecimal(right, left)
                            else:
                                self.assertEqual(right, left)
                print(f"Recalculated {count} formula cells from {name} in a disposable directory")


def structural_case(name, family):
    def check(self):
        sheet = getattr(self, family)[name]
        self.assertIn("struct:" + name, (ROOT / "docs" / "DATA_MIGRATION.md").read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(sheet.values), 3, "Empty or title-only reference sheet")
        self.assertIn("FICTIONAL", sheet["A2"].upper())
        for address in ANCHORS[name]:
            self.assertTrue(address in sheet.values or address in sheet.formulas, f"{name}!{address} missing")
    return check


for family, sheets in (("ceo", CEO), ("integrated", INTEGRATED)):
    for sheet in sheets:
        setattr(FictionalReferences, "test_struct:" + sheet, structural_case(sheet, family))


if __name__ == "__main__":
    unittest.main(verbosity=2)

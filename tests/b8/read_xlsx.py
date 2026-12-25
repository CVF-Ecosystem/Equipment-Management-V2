"""Read an Excel file the report made, independently of the code that wrote it, and print what is in it as JSON.

    python -B tests/b8/read_xlsx.py FILE

The archive is checked first (every CRC, every part well formed XML, no formula, macro or link), then
openpyxl reads the sheets as a spreadsheet program would.
"""

import json
import sys
import zipfile
from xml.etree import ElementTree

import openpyxl

path = sys.argv[1]
with zipfile.ZipFile(path) as archive:
    assert archive.testzip() is None, "a damaged part"
    parts = archive.namelist()
    for name in parts:
        assert not any(word in name.lower() for word in ("vba", "external", "macro")), name
        content = archive.read(name)
        root = ElementTree.fromstring(content)
        assert not any(node.tag.endswith("}f") for node in root.iter()), f"a formula in {name}"
        assert b"TargetMode" not in content, f"a link in {name}"

book = openpyxl.load_workbook(path)
sheets = []
for sheet in book.worksheets:
    rows = []
    for row in sheet.iter_rows():
        cells = []
        for cell in row:
            value = cell.value
            if hasattr(value, "isoformat"):
                value = value.isoformat()
            cells.append({"v": value, "t": cell.data_type, "f": cell.number_format})
        rows.append(cells)
    widths = [sheet.column_dimensions[openpyxl.utils.get_column_letter(i + 1)].width for i in range(sheet.max_column)]
    sheets.append({"name": sheet.title, "frozen": sheet.freeze_panes, "widths": widths, "rows": rows})
print(json.dumps({"parts": parts, "sheets": sheets}))

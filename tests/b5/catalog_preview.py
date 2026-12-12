"""Preview only the five-sheet synthetic catalog produced by this local trial."""

import argparse
import io
import re
import sys
import zipfile
import zlib
from copy import deepcopy
from datetime import UTC, datetime
from xml.etree import ElementTree as ET

from openpyxl import Workbook

MAX_FILE = 512 * 1024
MIB = 1024 * 1024
FIELDS = {
    "Nhóm": ("Mã nhóm", "Tên nhóm"),
    "Loại hư hỏng": ("Mã loại", "Tên loại"),
    "Nhân viên": ("Mã người", "Tên hiển thị"),
    "Thiết bị": ("Mã xe", "Tên xe", "Mã nhóm"),
    "Phân công": ("Mã xe", "Mã người", "Từ UTC", "Đến UTC"),
}
SAMPLE = [
    [("N01", "Xe nâng")],
    [("L01", "Hệ thống điện")],
    [("NV01", "Người mẫu 01"), ("NV02", "Người mẫu 02")],
    [("001", "Xe nâng 01", "N01"), ("XN-02", "Xe nâng 02", "N01")],
    [
        ("001", "NV01", "2026-12-01T00:00:00Z", "2026-12-05T00:00:00Z"),
        ("001", "NV02", "2026-12-05T00:00:00Z", "2026-12-10T00:00:00Z"),
    ],
]

SHEETS = [f"xl/worksheets/sheet{i}.xml" for i in range(1, 6)]


def generate(rows=SAMPLE):
    book = Workbook()
    book.remove(book.active)
    book.properties.creator = "V2"
    for (name, header), data in zip(FIELDS.items(), rows, strict=True):
        sheet = book.create_sheet(name)
        sheet.append(header)
        for r in data:
            sheet.append(r)
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def check(ok, reason="Cấu trúc khác mẫu V2"):
    if not ok:
        raise ValueError(reason)


def unpack(data):
    check(len(data) <= MAX_FILE, "Tệp vượt 512 KiB")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        items = z.infolist()
        names = z.namelist()
        check(
            len(items) <= 32 and len(names) == len(set(names)),
            "Quá nhiều thành phần hoặc trùng tên",
        )
        check(sum(i.file_size for i in items) <= 4 * MIB, "Tổng giải nén vượt 4 MiB")
        for i in items:
            check(
                i.file_size <= MIB
                and i.compress_type == zipfile.ZIP_DEFLATED
                and not i.flag_bits
                and i.orig_filename == i.filename,
                "Thành phần vượt 1 MiB hoặc sai kiểu nén",
            )
        return {i.filename: z.read(i) for i in items}


def metadata(data):
    # The generator writes UTC creation and modification times on every save.
    return re.sub(rb">[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z<", b"><", data)


def parse(data):
    files = unpack(data)
    template = unpack(generate())
    check(files.keys() == template.keys(), "Cần đúng 5 bảng mẫu và không có tệp ngoài")
    for name in files.keys() - set(SHEETS):
        if name == "docProps/core.xml":
            check(metadata(files[name]) == metadata(template[name]))
        else:
            check(
                files[name] == template[name], "Sai cấu trúc bảng, kiểu ô hoặc liên kết"
            )
    tables = []
    for sheet, (title, header) in zip(SHEETS, FIELDS.items(), strict=True):
        xml = files[sheet].decode("utf-8")
        check(
            not any(s in xml for s in ("<!", "<?", "\x00")) and xml.count("<") <= 14000,
            f"{title} · XML không hỗ trợ",
        )

        # Parse only the generated row fragment. All other sheet markup must match.
        def split(raw):
            a, sep, b = raw.partition("<sheetData>")
            body, end, c = b.partition("</sheetData>")
            check(sep and end)
            return re.sub(r'<dimension ref="A1:[A-H][0-9]{1,3}" />', "", a), body, c

        before, body, after = split(xml)
        first, _, last = split(template[sheet].decode("utf8"))
        check(
            (before, after) == (first, last),
            f"{title} · Cấu trúc ngoài bảng không hợp lệ",
        )
        check(
            re.search(r"<(?!/?(?:row|c|is|t|f|v)(?:[ />]))", body) is None,
            f"{title} · Phần tử ngoài mẫu",
        )
        root = ET.fromstring("<data>" + body + "</data>")
        check(
            1 <= len(root) <= 201, f"{title} · Cần tiêu đề và tối đa 200 dòng dữ liệu"
        )
        rows = []
        for n, row in enumerate(root, 1):
            pos = f"{title} · dòng {n}"
            check(
                row.tag == "row" and row.attrib == {"r": str(n)} and len(row) <= 8,
                pos + " · Sai dòng hoặc quá 8 cột",
            )
            cells = []
            for col, cell in enumerate(row):
                addr = chr(65 + col) + str(n)
                loc = f"{pos} · {addr} · "
                check(cell.find("f") is None, loc + "Không nhận công thức")
                check(
                    cell.tag == "c" and cell.attrib == {"r": addr, "t": "inlineStr"},
                    loc + "Cần ô chữ, không để trống hoặc bỏ cột",
                )
                check(
                    len(cell) == 1
                    and cell[0].tag == "is"
                    and len(cell[0]) == 1
                    and cell[0][0].tag == "t"
                    and not len(cell[0][0]),
                    loc + "Sai định dạng chữ",
                )
                value = cell[0][0].text or ""
                check(0 < len(value) <= 200 and value.strip(), loc + "Cần 1–200 ký tự")
                cells.append(value)
            if n == 1:
                check(tuple(cells) == header, pos + " · Sai tiêu đề hoặc thừa cột")
            else:
                check(len(cells) == len(header), pos + " · Sai số cột")
                rows.append(cells)
        tables.append(rows)
    return tables


def validate(tables):
    errors = []
    codes = [set() for _ in range(4)]
    periods = {}
    for i, (title, rows) in enumerate(zip(FIELDS, tables, strict=True)):
        for n, row in enumerate(rows, 2):

            def error(col, why, title=title, n=n):
                errors.append(f"{title} · dòng {n} · {chr(65 + col)}{n} · {why}")

            key = row[0].strip().upper()
            if i < 4:
                if key in codes[i]:
                    error(0, "Trùng mã trong bảng")
                codes[i].add(key)
            if i == 3 and row[2].strip().upper() not in codes[0]:
                error(2, "Không có nhóm tương ứng")
            if i != 4:
                continue
            if key not in codes[3]:
                error(0, "Không có xe tương ứng")
            if row[1].strip().upper() not in codes[2]:
                error(1, "Không có nhân viên tương ứng")
            dates = []
            for col in (2, 3):
                try:
                    instant = datetime.strptime(row[col], "%Y-%m-%dT%H:%M:%SZ").replace(
                        tzinfo=UTC
                    )
                    if instant.strftime("%Y-%m-%dT%H:%M:%SZ") != row[col]:
                        raise ValueError
                    dates.append(instant)
                except ValueError:
                    error(col, "Sai mốc UTC")
            if len(dates) == 2:
                start, end = dates
                if start >= end:
                    error(3, "Kết thúc phải sau bắt đầu")
                elif any(start < b and a < end for a, b in periods.get(key, ())):
                    error(2, "Trùng thời gian phân công xe")
                else:
                    periods.setdefault(key, []).append((start, end))
    return errors


def preview(data):
    try:
        tables = parse(data)
    except (
        zipfile.BadZipFile,
        ET.ParseError,
        UnicodeError,
        zlib.error,
        NotImplementedError,
        EOFError,
    ):
        return ["Tệp không đúng định dạng mẫu XLSX"]
    except ValueError as e:
        return [str(e)]
    return validate(tables)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", choices=["valid", "errors"], default="valid")
    options = parser.parse_args()

    rows = deepcopy(SAMPLE)
    if options.case == "errors":
        rows[3].append((" xn-02 ", "Xe thử", "N99"))
    data = generate(rows)
    errors = preview(data)
    if not errors:
        rows = parse(data)
    print("Xem trước tại máy · Không ghi dữ liệu")
    for title, records in zip(FIELDS, rows, strict=True):
        print(f"{title} ({len(records)})")
        for record in records:
            print("  " + " | ".join(record))
    print("\n".join(errors) if errors else "Mẫu hợp lệ")
    return int(bool(errors))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    raise SystemExit(main())

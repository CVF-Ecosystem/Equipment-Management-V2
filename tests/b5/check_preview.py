"""C03 isolated generated workbooks. No filesystem input or database."""

import io
import zipfile
from copy import deepcopy

from catalog_preview import (
    MAX_FILE,
    MIB,
    SAMPLE,
    SHEETS,
    generate,
    parse,
    preview,
    unpack,
)


def pack(parts):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, value in parts.items():
            z.writestr(name, value)
    return out.getvalue()


def verify():
    good = generate()
    assert not preview(good)
    assert parse(good)[3][0][0] == "001"
    assert preview(b"bad")
    assert preview(good + b"0" * MAX_FILE)
    parts = unpack(good)
    assert preview(pack(parts | {"xl/vbaProject.bin": b"x"}))
    assert preview(pack(parts | {"xl/externalLinks/externalLink1.xml": b"x"}))
    for size, num, expected in [
        (MIB + 1, 1, "1 MiB"),
        (MIB, 5, "4 MiB"),
        (1, 33, "thành phần"),
    ]:
        wrong = pack({str(i): b"x" * size for i in range(num)})
        assert expected in preview(wrong)[0]
    for tag in [b"<!DOCTYPE x>", b"<?xml version='1.0'?>"]:
        assert preview(pack(parts | {SHEETS[0]: tag + parts[SHEETS[0]]}))
    sample = deepcopy(SAMPLE)
    sample[3].append((" xn-02 ", "Trùng", "N99"))
    sample[4].append(("001", "NV99", *SAMPLE[4][0][2:]))
    errors = preview(generate(sample))
    assert len(errors) == 4 and all(
        any(addr in msg for msg in errors) for addr in ["A4", "C4", "B4"]
    )
    for value, expected in [("=1+1", "công thức"), ("x" * 201, "200"), (12, "ô chữ")]:
        sample = deepcopy(SAMPLE)
        sample[0].append(("Z", value))
        assert expected in preview(generate(sample))[0]
    for record in [
        ("001", "NV01", "wrong", "wrong"),
        ("002", "NV01", *SAMPLE[4][0][2:]),
        ("001", "NV01", *SAMPLE[4][0][2:][::-1]),
    ]:
        sample = deepcopy(SAMPLE)
        sample[4].append(record)
        assert preview(generate(sample))
    sample = deepcopy(SAMPLE)
    sample[0] = [(str(i), "a" * 200) for i in range(200)]
    sample[3] = [("001", "Xe", "1")]
    assert not preview(generate(sample))
    sample[0].append(("K", "Tên"))
    assert "200 dòng" in preview(generate(sample))[0]
    people = SHEETS[2]
    assert preview(pack(parts | {people: parts[people].replace(b"A1", b"Z1")}))
    import openpyxl

    ws = openpyxl.load_workbook(io.BytesIO(good))
    ws["Nhân viên"]["C1"] = "Vai trò"
    out = io.BytesIO()
    ws.save(out)
    assert preview(out.getvalue())
    print(
        "C03 preview OK · 5 sheets, codes, references, periods, formula, role, XML, archive and limits"
    )


if __name__ == "__main__":
    verify()

"""Small RGB PNG subset for the isolated B2 photo fixture."""

import re
import struct
import zlib
from email.parser import BytesHeaderParser

FILE_LIMIT = 64 * 1024
BODY_LIMIT = 68 * 1024


class DecodedSizeExceeded(ValueError):
    """Image scanlines exceed the fixture's decompression budget."""


def multipart_file(boundary, raw):
    if not boundary or not re.fullmatch(r"[A-Za-z0-9_.-]{1,70}", boundary):
        raise ValueError("boundary")
    delimiter = b"--" + boundary.encode("ascii")
    start, end = delimiter + b"\r\n", b"\r\n" + delimiter + b"--"
    if raw.endswith(b"\r\n"):
        raw = raw[:-2]
    if not raw.startswith(start) or not raw.endswith(end):
        raise ValueError("incomplete form")
    part = raw[len(start) : -len(end)]
    headers, sep, data = part.partition(b"\r\n\r\n")
    if not sep or not data or len(headers) > 4096 or b"\r\n" + delimiter in part:
        raise ValueError("expected one nonempty part")
    fields = BytesHeaderParser().parsebytes(headers + b"\r\n\r\n")
    if (
        fields.defects
        or len(fields.get_all("Content-Disposition", [])) != 1
        or fields.get_content_disposition() != "form-data"
        or fields.get_param("name", header="Content-Disposition") != "file"
        or not fields.get_filename()
    ):
        raise ValueError("file field")
    return fields.get_content_type(), data


def valid_png(data):
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return False
    pos = 8
    parts = []
    while pos < len(data):
        if len(parts) >= 4 or pos + 12 > len(data):
            return False
        n, kind = struct.unpack_from(">I4s", data, pos)
        stop = pos + 8 + n
        if stop + 4 > len(data):
            return False
        if zlib.crc32(data[pos + 4 : stop]) != int.from_bytes(
            data[stop : stop + 4], "big"
        ):
            return False
        parts.append((kind, data[pos + 8 : stop]))
        pos = stop + 4
    kinds = [k for k, _ in parts]
    if kinds not in ([b"IHDR", b"IDAT", b"IEND"], [b"IHDR", b"tEXt", b"IDAT", b"IEND"]):
        return False
    if len(parts[0][1]) != 13 or parts[-1][1]:
        return False
    if len(parts) == 4 and not re.fullmatch(rb"Sample\x00x*", parts[1][1]):
        return False
    width, height, fmt = struct.unpack(">II5s", parts[0][1])
    stride = 1 + width * 3
    size = stride * height
    if not width or not height or fmt != b"\x08\x02\x00\x00\x00":
        return False
    if size > 256 * 1024:
        raise DecodedSizeExceeded
    stream = zlib.decompressobj()
    try:
        pixels = stream.decompress(parts[-2][1], size + 1)
    except zlib.error:
        return False
    return (
        stream.eof
        and not stream.unused_data
        and len(pixels) == size
        and not any(pixels[::stride])
    )

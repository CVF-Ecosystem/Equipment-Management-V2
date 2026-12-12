"""Run an isolated import from the generated five-sheet sample. No external input."""

import argparse
import json
import secrets
import subprocess
import sys
import time

from catalog import APP, DIST, HERE, b3, base
from catalog_preview import generate, parse, validate

WEB = APP / "web" / "import"
SEED = [f"{site}-{role}" for site in "ABC" for role in ("M", "D")]


def sql_source(name):
    return (APP / name).read_text(encoding="utf-8-sig")


def empty_schema():
    # Keep the reviewed B3/B5 entry points intact. Fail on unexpected fixture boundaries.
    ddl, seed = sql_source("schema.sql").split(
        "INSERT INTO member(site, id, role) VALUES"
    )
    assert seed.count("INSERT INTO") == 2 and seed.rstrip().endswith(
        "('B', 'B-O', 'X');"
    )
    before, tail = sql_source("b5.sql").split(
        "INSERT INTO employee(site, id, member_id, role) VALUES"
    )
    fixture, after = tail.split("ALTER TABLE member ADD COLUMN employee text;")
    assert fixture.count(";") == 1
    return [
        "BEGIN;\n" + ddl + sql_source("worker.sql") + "\nCOMMIT;",
        before + "ALTER TABLE member ADD COLUMN employee text;" + after,
        sql_source("catalog.sql"),
        sql_source("import.sql"),
    ]


class ImportLab(base["Trial"]):
    def __init__(self):
        super().__init__("test")
        self.accounts = {key: secrets.token_hex(16) + "Z!9" for key in SEED}
        self.initializing = False

    def setup_empty(self):
        self.initializing = True
        super().setup()
        assert not self.initializing
        assert self.sql("SELECT count(*) FROM equipment") == "0"
        assert self.sql(
            "SELECT string_agg(id,',' ORDER BY id) FROM member"
        ) == ",".join(sorted(SEED))
        assert self.sql("SELECT count(*) FROM account") == "0"

    def sql(self, statement):
        if self.initializing:
            # Lab.setup supplies its default seeded schema once after verifying local Docker.
            expected = (
                "BEGIN;\n"
                + sql_source("schema.sql")
                + "\n"
                + sql_source("worker.sql")
                + "\nCOMMIT;"
            )
            assert statement == expected
            self.initializing = False
            for ddl in empty_schema():
                super().sql(ddl)
            return ""
        return super().sql(statement)

    def boot_import(self, seed=True, fixture=True):
        self.cfg["B3_SESSION_MODE"] = "identity"
        options = {}
        if seed:
            options["B5_SEED_PASSWORD"] = json.dumps(
                {k: self.accounts[k] for k in SEED}
            )
        if fixture:
            options["B3_CLOCK"] = "fixture"
        self.start("api", **options)
        self.start("worker")
        base["wait"](lambda: self.health() == 200, 25)
        if seed:
            assert self.sql("SELECT count(*) FROM account") == "6"


def sample():
    tables = parse(generate())
    assert validate(tables) == []
    return {"tables": tables}


def build_import():
    node = APP / "node_modules"
    b3["run"](
        "node", node / "typescript/bin/tsc", "-p", WEB / "tsconfig.json", "--noEmit"
    )
    b3["run"](
        "node",
        node / "vite/bin/vite.js",
        "build",
        WEB,
        "--outDir",
        DIST / "import",
        "--emptyOutDir",
    )
    target = DIST / "import" / "sample.json"
    target.write_text(json.dumps(sample(), ensure_ascii=False), encoding="utf8")
    print("Import UI built with generated XLSX rows", flush=True)


def browser(lab):
    probe = DIST / "import-probe.js"
    script = (HERE / "import_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runImport(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "import"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/import/index.html", flush=True)
    for name in SEED:
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = ImportLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        lab.setup_empty()
        lab.boot_import(fixture=mode == "api")
        if mode == "api":
            from check_import import verify

            verify(lab, sample())
        elif mode == "web":
            browser(lab)
        else:
            serve(lab)
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["api", "web", "serve"])
    args = parser.parse_args()
    if args.only:
        b3["build"]()
        if args.only != "api":
            build_import()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "import_lab.py", "--only", mode],
                check=True,
            )

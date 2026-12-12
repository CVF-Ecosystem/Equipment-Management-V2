"""D09-D12. Interrupt only the API and worker created for this trial."""

import secrets
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

from catalog import APP, DIST, HERE, b3, base
from flow_lab import build_flow, seed
from queue_lab import QueueLab

SOURCE = APP / "web/shell"
FLOW = DIST / "flow"


def browser(lab, stack):
    origin = f"http://127.0.0.1:{lab.port}"
    token = "/" + secrets.token_hex(24)
    steps = ["install", "stop", "start"]

    def create(path, data):
        with path.open("xb") as f:
            stack.callback(path.unlink)
            f.write(data)

    class Signal(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            if self.headers.get("Origin") != origin or self.path != token or not steps:
                self.send_error(403)
                return
            step = steps.pop(0)
            if step == "install":
                create(FLOW / "reconnect.js", (SOURCE / "reconnect.js").read_bytes())
            elif step == "stop":
                lab.shutdown()
            else:
                lab.boot_import(seed=False, fixture=True)
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", origin)
            self.end_headers()

    index = FLOW / "index.html"
    original = index.read_bytes()
    assert b"</body>" in original
    assert not (FLOW / "reconnect.js").exists()
    create(FLOW / "register.js", (SOURCE / "register.js").read_bytes())
    stack.callback(index.write_bytes, original)
    index.write_bytes(
        original.replace(
            b"</body>", b'<script src="/flow/register.js"></script></body>'
        )
    )
    with HTTPServer(("127.0.0.1", 0), Signal) as http:
        lab.accounts["catalogJourney"] = "shell"
        lab.accounts["signal"] = f"http://127.0.0.1:{http.server_port}{token}"
        script = (HERE / "shell_journey.js").read_text(encoding="utf8")
        create(
            DIST / "shell-probe.js",
            ("export function runShell(accounts){\n" + script + "\n}").encode(),
        )
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            base["browser"](lab)
            assert not steps
        finally:
            http.shutdown()
            thread.join()
            lab.accounts.pop("catalogJourney")
            lab.accounts.pop("signal")
    assert lab.counts() == "0|0|0|0|0"
    assert lab.sql("SELECT count(*) FROM offline_owner") == "2"


def trial():
    b3["run"]("node", HERE / "shell_routes.cjs")
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        with ExitStack() as stack:
            browser(lab, stack)
        lab.sensitive_logs()
        print("D09-D12 restart, login, owner isolation and log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()

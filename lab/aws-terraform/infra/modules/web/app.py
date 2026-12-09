"""The lab website: a visit counter and a guestbook, stored in PostgreSQL on RDS.

Standard library plus psycopg2. The database password comes from SSM Parameter
Store at first use, through the server's IAM role: no secret on disk or in code.
"""
import html
import json
import subprocess
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import psycopg2

CFG = json.load(open("/opt/lab/config.json"))
_password = None


def db_password():
    global _password
    if _password is None:
        out = subprocess.run(
            ["aws", "ssm", "get-parameter", "--name", CFG["param"], "--with-decryption",
             "--query", "Parameter.Value", "--output", "text", "--region", CFG["region"]],
            capture_output=True, text=True, check=True)
        _password = out.stdout.strip()
    return _password


def query(fn):
    """Open a connection, run fn(cursor) in one transaction, commit, close."""
    conn = psycopg2.connect(host=CFG["host"], dbname=CFG["db"], user=CFG["user"],
                            password=db_password(), connect_timeout=5, sslmode="require")
    try:
        with conn, conn.cursor() as cur:
            cur.execute("CREATE TABLE IF NOT EXISTS visits (id serial PRIMARY KEY, at timestamptz DEFAULT now())")
            cur.execute("CREATE TABLE IF NOT EXISTS notes (id serial PRIMARY KEY, name text NOT NULL,"
                        " body text NOT NULL, at timestamptz DEFAULT now())")
            return fn(cur)
    finally:
        conn.close()


def instance_id():
    """Ask the instance metadata service (IMDSv2: get a token first)."""
    try:
        token_req = urllib.request.Request(
            "http://169.254.169.254/latest/api/token", method="PUT",
            headers={"X-aws-ec2-metadata-token-ttl-seconds": "60"})
        token = urllib.request.urlopen(token_req, timeout=2).read().decode()
        id_req = urllib.request.Request(
            "http://169.254.169.254/latest/meta-data/instance-id",
            headers={"X-aws-ec2-metadata-token": token})
        return urllib.request.urlopen(id_req, timeout=2).read().decode()
    except OSError:
        return "unknown"


INSTANCE = instance_id()
PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Lab website</title>
<style>body{{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#1f2933}}
code{{background:#eef2f7;padding:1px 5px;border-radius:4px}} li{{margin:4px 0}}
input,button{{font:inherit;padding:6px 10px}} .muted{{color:#62707f;font-size:.9em}}</style></head><body>
<h1>Hello from EC2</h1>
<p>Served by instance <code>{instance}</code>, reading and writing PostgreSQL at <code>{host}</code>.</p>
{body}
<p class="muted">Built by Terraform from GitHub Actions. Tear it down and rebuild it: the code is the server.</p>
</body></html>"""


class Handler(BaseHTTPRequestHandler):
    def send_page(self, status, body):
        data = PAGE.format(instance=INSTANCE, host=html.escape(CFG["host"]), body=body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path != "/":
            self.send_error(404)
            return
        def visit(cur):
            cur.execute("INSERT INTO visits DEFAULT VALUES")
            cur.execute("SELECT count(*) FROM visits")
            count = cur.fetchone()[0]
            cur.execute("SELECT name, body, to_char(at, 'YYYY-MM-DD HH24:MI') FROM notes ORDER BY id DESC LIMIT 10")
            return count, cur.fetchall()
        try:
            visits, notes = query(visit)
        except Exception as e:  # the database can take a few minutes on the first apply
            self.send_page(503, "<p><strong>The database isn't reachable yet.</strong> On a first apply RDS takes"
                                " a few minutes. Refresh shortly.</p><p class='muted'>" + html.escape(str(e)) + "</p>")
            return
        items = "".join(f"<li><strong>{html.escape(n)}</strong>: {html.escape(b)} <span class='muted'>{t}</span></li>"
                        for n, b, t in notes) or "<li class='muted'>No notes yet.</li>"
        self.send_page(200, f"<p>This page has been viewed <strong>{visits}</strong> times."
                            " Every view is a row in the database.</p>"
                            "<h2>Guestbook</h2><form method='post' action='/note'>"
                            "<input name='name' placeholder='Name' maxlength='40' required> "
                            "<input name='body' placeholder='Note' maxlength='200' required> "
                            f"<button>Sign</button></form><ul>{items}</ul>")

    def do_POST(self):
        if self.path != "/note":
            self.send_error(404)
            return
        length = min(int(self.headers.get("Content-Length") or 0), 4096)
        form = urllib.parse.parse_qs(self.rfile.read(length).decode())
        name = form.get("name", [""])[0].strip()[:40]
        body = form.get("body", [""])[0].strip()[:200]
        if name and body:
            try:
                query(lambda cur: cur.execute("INSERT INTO notes (name, body) VALUES (%s, %s)", (name, body)))
            except Exception:
                self.send_page(503, "<p>The database isn't reachable right now. Go back and try again.</p>")
                return
        self.send_response(303)
        self.send_header("Location", "/")
        self.end_headers()


if __name__ == "__main__":
    ThreadingHTTPServer(("", 80), Handler).serve_forever()

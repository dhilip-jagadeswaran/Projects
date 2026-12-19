import argparse
import http.server
import json
import secrets
import sys
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

from sqlalchemy import select

from app.auth.security import hash_password
from app.config import get_settings
from app.db.models import User
from app.db.session import get_session_factory


def bootstrap_users() -> None:
    """Create initial mother and admin accounts if missing and passwords are set."""
    settings = get_settings()
    session_factory = get_session_factory()

    accounts = [
        (settings.mother_username, settings.mother_display_name, "mother", "ta", settings.mother_password),
        (settings.admin_username, settings.admin_display_name, "admin", "en", settings.admin_password),
    ]

    with session_factory() as db:
        for username, display_name, role, lang, password in accounts:
            if not password:
                print(f"Skipping '{username}' ({role}): password env var is empty.", file=sys.stderr)
                continue
            existing = db.scalar(select(User).where(User.username == username))
            if existing is not None:
                print(f"User '{username}' already exists.")
                continue
            db.add(
                User(
                    username=username,
                    display_name=display_name,
                    role=role,
                    preferred_lang=lang,
                    password_hash=hash_password(password),
                )
            )
            print(f"Created {role} user '{username}'.")
        db.commit()


def run_google_oauth(client_secret_path: Path, output_path: Path) -> None:
    """Run a local browser OAuth flow and save authorized_user credentials for Google Sheets."""
    raw = json.loads(client_secret_path.read_text(encoding="utf-8"))
    cfg = raw.get("installed") or raw.get("web") or raw
    client_id = cfg["client_id"]
    client_secret = cfg["client_secret"]
    auth_uri = cfg.get("auth_uri", "https://accounts.google.com/o/oauth2/auth")
    token_uri = cfg.get("token_uri", "https://oauth2.googleapis.com/token")

    state = secrets.token_urlsafe(16)
    result: dict[str, str] = {}

    class _CallbackHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(parsed.query)
            if qs.get("state", [""])[0] == state and "code" in qs:
                result["code"] = qs["code"][0]
                self.send_response(200)
                self.send_header("Content-Type", "text/html")
                self.end_headers()
                self.wfile.write(b"<h2>FoodTrack AI connected! You can close this tab.</h2>")
            else:
                result["error"] = qs.get("error", ["unknown_error"])[0]
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"OAuth failed. Check terminal.")

        def log_message(self, format: str, *args) -> None:
            return

    server = http.server.HTTPServer(("127.0.0.1", 0), _CallbackHandler)
    redirect_uri = f"http://127.0.0.1:{server.server_port}"
    params = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "https://www.googleapis.com/auth/spreadsheets",
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    url = f"{auth_uri}?{params}"
    print(f"Opening browser for Google sign-in:\n{url}\n")
    webbrowser.open(url)
    server.handle_request()
    server.server_close()

    if "code" not in result:
        raise RuntimeError(f"Google OAuth did not succeed: {result.get('error')}")

    token_body = urllib.parse.urlencode(
        {
            "code": result["code"],
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        }
    ).encode("utf-8")
    req = urllib.request.Request(token_uri, data=token_body, method="POST")
    with urllib.request.urlopen(req, timeout=20) as resp:
        tokens = json.loads(resp.read().decode("utf-8"))

    creds_out = {
        "type": "authorized_user",
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": tokens["refresh_token"],
        "token_uri": token_uri,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(creds_out, indent=2), encoding="utf-8")
    print(f"Saved OAuth credentials to {output_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="FoodTrack AI admin CLI")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("bootstrap-users")

    oauth_p = sub.add_parser("google-oauth")
    oauth_p.add_argument("client_secret", type=Path, help="Path to Google OAuth client_secret.json")
    oauth_p.add_argument(
        "--output",
        type=Path,
        default=Path("../secrets/google-service-account.json"),
        help="Where to write authorized_user JSON",
    )

    args = parser.parse_args()
    if args.command == "bootstrap-users":
        bootstrap_users()
    elif args.command == "google-oauth":
        run_google_oauth(args.client_secret, args.output)


if __name__ == "__main__":
    main()

import os
import sys
import requests
from playwright.sync_api import sync_playwright

CLIENT = os.environ.get("SGNL_CLIENT_NAME", "")
CALLBACK_ID = "Console"
BASE = f"https://{CLIENT}.sgnlapis.cloud/auth/v2"
SESSION_DIR = os.path.expanduser("~/.sgnl-sso-session")


def get_id_token(timeout_s=300):
    """Complete SSO login in a browser and return the SGNL idToken.

    Uses a persistent browser profile so the IdP session is saved between
    runs.  First invocation requires interactive login; subsequent runs
    complete SSO automatically while the IdP session is still valid.
    """
    r = requests.get(
        f"{BASE}/clients/{CLIENT}/signInWithSSO",
        params={"callbackUrlId": CALLBACK_ID},
        allow_redirects=False,
    )
    if "Location" not in r.headers:
        raise RuntimeError(
            f"signInWithSSO did not redirect (HTTP {r.status_code}): {r.text[:200]}"
        )
    idp_url = r.headers["Location"]

    captured = {}

    def on_response(response):
        """Scan every JSON response for the idToken - the ssoSessions
        exchange may go through sgnl.cloud/api/ (proxy) rather than
        sgnlapis.cloud directly."""
        if "idToken" in captured or not response.ok:
            return
        ct = response.headers.get("content-type", "")
        if "json" not in ct:
            return
        try:
            body = response.json()
            if isinstance(body, dict) and "idToken" in body:
                captured["idToken"] = body["idToken"]
        except Exception:
            pass

    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(SESSION_DIR, headless=False)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.on("response", on_response)

        # Clear SGNL cookies so the ssoSessions token exchange is forced
        # every run.  IdP cookies are preserved for automatic login.
        all_cookies = ctx.cookies()
        idp_cookies = [c for c in all_cookies if "sgnl.cloud" not in c.get("domain", "")]
        ctx.clear_cookies()
        if idp_cookies:
            ctx.add_cookies(idp_cookies)

        try:
            page.goto(idp_url)
        except Exception:
            pass

        # Wait for SSO to finish - browser lands on the SGNL console
        page.wait_for_url(f"https://{CLIENT}.sgnl.cloud/**", timeout=timeout_s * 1000)

        # Give the ssoSessions response a moment to arrive
        if "idToken" not in captured:
            page.wait_for_timeout(5000)

        ctx.close()

    if "idToken" not in captured:
        raise RuntimeError(
            "SSO completed but idToken was not found in any API response. "
            "The token exchange may happen server-side."
        )
    return captured["idToken"]


if __name__ == "__main__":
    try:
        token = get_id_token()
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)
    print(token)

"""Scam-link and scam-message checker (lexical, offline).

The checker never opens the link: it reads only the text of the URL, so a
dangerous page is never visited and nothing leaks to the sender. Output is a
risk score plus plain-language reasons; like the transaction model it is a
decision aid, not proof that a link is malicious.
"""
from __future__ import annotations

import ipaddress
import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

# Official domains of brands that scammers commonly imitate in Pakistan.
BRANDS = {
    "hbl": "hbl.com", "meezanbank": "meezanbank.com", "meezan": "meezanbank.com",
    "ubl": "ubldigital.com", "mcb": "mcb.com.pk", "alfalah": "bankalfalah.com",
    "bankalfalah": "bankalfalah.com", "jazzcash": "jazzcash.com.pk",
    "easypaisa": "easypaisa.com.pk", "sadapay": "sadapay.pk", "nayapay": "nayapay.com",
    "bisp": "bisp.gov.pk", "fbr": "fbr.gov.pk", "nadra": "nadra.gov.pk", "sbp": "sbp.org.pk",
    "paypal": "paypal.com", "google": "google.com", "microsoft": "microsoft.com",
    "apple": "apple.com", "amazon": "amazon.com", "facebook": "facebook.com",
    "instagram": "instagram.com", "whatsapp": "whatsapp.com", "daraz": "daraz.pk",
    "netflix": "netflix.com", "binance": "binance.com",
}
OFFICIAL = set(BRANDS.values()) | {"ubl.com.pk", "mcb.com", "jazz.com.pk", "telenor.com.pk",
                                  "accounts.google.com", "live.com", "microsoftonline.com"}
TWO_LEVEL = {"com.pk", "gov.pk", "edu.pk", "org.pk", "net.pk", "co.uk", "com.au", "co.in",
             "org.uk", "ac.uk", "com.br"}
RISKY_TLDS = {"xyz", "top", "icu", "tk", "ml", "ga", "cf", "gq", "buzz", "click", "link",
              "rest", "shop", "online", "site", "live", "info", "cc", "monster", "cyou", "sbs", "lol"}
SHORTENERS = {"bit.ly", "tinyurl.com", "t.ly", "is.gd", "cutt.ly", "rb.gy", "goo.su", "s.id",
              "shorturl.at", "tiny.cc", "ow.ly"}
FREE_HOSTS = {"web.app", "firebaseapp.com", "000webhostapp.com", "blogspot.com", "weebly.com",
              "wixsite.com", "netlify.app", "github.io", "pages.dev", "ngrok-free.app",
              "glitch.me", "repl.co", "herokuapp.com", "duckdns.org", "workers.dev"}
KEYWORDS = ["login", "signin", "verify", "verification", "secure", "update", "account",
            "bonus", "reward", "prize", "claim", "kyc", "otp", "unlock", "suspend", "blocked",
            "gift", "wallet", "password", "confirm", "refund", "lucky", "winner", "free",
            "inaam", "support", "helpdesk", "billing", "payment", "8171", "ehsaas"]
RISKY_EXT = (".apk", ".exe", ".scr", ".zip", ".rar", ".bat", ".msi")

LINK_FEATURES = [
    "url_length_log", "host_length", "path_length_log", "subdomain_depth", "host_hyphens",
    "host_digits", "has_ip", "has_at", "punycode", "non_ascii", "risky_tld", "shortener",
    "free_hosting", "no_https", "brand_mismatch", "typosquat", "keyword_hits",
    "host_entropy", "query_params", "has_port", "risky_extension", "double_slash", "official",
]

REASONS = {
    "has_ip": "Uses a raw IP address instead of a domain name",
    "has_at": "Contains '@', which hides the real destination",
    "punycode": "Uses look-alike (punycode) characters in the domain",
    "non_ascii": "Contains non-Latin characters that can imitate real letters",
    "risky_tld": "Ends in a domain extension that is cheap and often abused",
    "shortener": "Is a shortened link that hides the real destination",
    "free_hosting": "Is hosted on a free site builder, not on a company domain",
    "no_https": "Does not use an encrypted (https) connection",
    "brand_mismatch": "Mentions {brand} but is not on {official}",
    "typosquat": "Domain looks like {official} with a small spelling change",
    "keyword_hits": "Uses pressure words such as {words}",
    "has_port": "Points to an unusual network port",
    "risky_extension": "Downloads a file or app directly ({ext})",
    "double_slash": "Contains a redirect-style '//' inside the path",
    "subdomain_depth": "Has an unusually long chain of sub-domains",
}


def normalise(url: str) -> str:
    url = url.strip().strip("<>\"'()[]")
    return url if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", url) else "http://" + url


def registered_domain(host: str) -> str:
    parts = host.split(".")
    if len(parts) >= 3 and ".".join(parts[-2:]) in TWO_LEVEL:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def _edit(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def _entropy(s: str) -> float:
    if not s:
        return 0.0
    n = len(s)
    return -sum(c / n * math.log2(c / n) for c in Counter(s).values())


def url_features(url: str) -> tuple[dict, dict]:
    """Returns (numeric features, evidence used to word the reasons)."""
    raw = url.strip()
    u = urlsplit(normalise(raw))
    host = (u.hostname or "").lower().rstrip(".")
    path = u.path or ""
    reg = registered_domain(host)
    label = reg.split(".")[0]
    ev: dict = {}
    try:
        ipaddress.ip_address(host)
        is_ip = 1.0
    except ValueError:
        is_ip = 0.0
    official = float(any(host == d or host.endswith("." + d) for d in OFFICIAL))
    low = raw.lower()
    brand_hit = None if official else next(
        (b for b in BRANDS if (re.search(rf"(?<![a-z]){b}(?![a-z])", low) if len(b) <= 3 else b in low)), None)
    squat = None
    if not official and not is_ip:
        for b, dom in BRANDS.items():
            bl = dom.split(".")[0]
            dist = _edit(label.replace("0", "o").replace("1", "l"), bl)
            if label != bl and (dist <= 1 if len(bl) <= 5 else dist <= 2) and len(label) >= 3:
                squat = dom
                break
    words = [k for k in KEYWORDS if k in low]
    ext = next((e for e in RISKY_EXT if path.lower().endswith(e)), None)
    try:
        port = u.port
    except ValueError:
        port = None
    f = {
        "url_length_log": math.log1p(len(raw)),
        "host_length": float(len(host)),
        "path_length_log": math.log1p(len(path) + len(u.query)),
        "subdomain_depth": float(max(host.count(".") - reg.count("."), 0)) if not is_ip else 0.0,
        "host_hyphens": float(host.count("-")),
        "host_digits": float(sum(ch.isdigit() for ch in host)) if not is_ip else 0.0,
        "has_ip": is_ip,
        "has_at": float("@" in (u.netloc + path)),
        "punycode": float("xn--" in host),
        "non_ascii": float(any(ord(ch) > 127 for ch in raw)),
        "risky_tld": float(host.rsplit(".", 1)[-1] in RISKY_TLDS),
        "shortener": float(reg in SHORTENERS or host in SHORTENERS),
        "free_hosting": float(any(host.endswith(h) for h in FREE_HOSTS)),
        "no_https": float(u.scheme != "https"),
        "brand_mismatch": float(brand_hit is not None),
        "typosquat": float(squat is not None),
        "keyword_hits": float(len(words)),
        "host_entropy": _entropy(host.replace(".", "")),
        "query_params": float(u.query.count("&") + bool(u.query)),
        "has_port": float(port is not None and port not in (80, 443)),
        "risky_extension": float(ext is not None),
        "double_slash": float("//" in path),
        "official": official,
    }
    ev.update(host=host, domain=reg, brand=brand_hit, official=BRANDS.get(brand_hit, squat) or squat,
              words=words[:3], ext=ext)
    return f, ev


@lru_cache(maxsize=1)
def _model(path: str | None = None) -> dict:
    p = Path(path) if path else Path(__file__).resolve().parents[1] / "artifacts" / "models" / "links.json"
    return json.loads(p.read_text())


def check_url(url: str, model: dict | None = None) -> dict:
    m = model or _model()
    f, ev = url_features(url)
    x = [f[k] for k in LINK_FEATURES]
    contrib = [m["coef"][i] * (x[i] - m["mean"][i]) / m["scale"][i] for i in range(len(x))]
    z = m["intercept"] + sum(contrib)
    p = 1 / (1 + math.exp(-z))
    reasons = []
    schemeless = normalise(url) != url.strip().strip("<>\"'()[]")
    for k, c in sorted(zip(LINK_FEATURES, contrib), key=lambda t: -t[1]):
        if c <= 0.15 or k not in REASONS or not f[k]:
            continue
        if (k == "no_https" and schemeless) or (k == "keyword_hits" and f["official"]):
            continue    # unknown scheme / ordinary words on an official site are not evidence
        reasons.append(REASONS[k].format(brand=(ev["brand"] or "a brand").upper(),
                                         official=ev["official"] or "its official site",
                                         words=", ".join(f"'{w}'" for w in ev["words"]) or "-",
                                         ext=ev["ext"]))
    if f["official"] and p < 0.5:
        reasons.insert(0, f"Domain {ev['domain']} is an official domain of a known organisation")
    verdict = "dangerous" if p >= m["thresholds"]["dangerous"] else \
        "suspicious" if p >= m["thresholds"]["suspicious"] else "likely_safe"
    return dict(url=url, host=ev["host"], domain=ev["domain"], risk=round(p, 4),
                verdict=verdict, reasons=reasons[:5], features=f)


URL_RE = re.compile(r"(?:(?:https?://|www\.)[^\s<>\"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|pk|net|org|xyz|top|info|ly|gd|io|app|link|click|site|online|shop|live|cc|me|co|at|tk|ml|icu|buzz|dev)(?:/[^\s<>\"']*)?)",
                    re.I)
TEXT_CUES = {
    "urgency": ["urgent", "immediately", "within 24", "today only", "last chance", "suspended",
                "blocked", "band ho", "foran", "expire"],
    "reward": ["won", "winner", "prize", "lucky", "reward", "inaam", "mubarak", "cash back",
               "rs", "pkr", "lottery", "gift"],
    "credential_request": ["otp", "pin", "cnic", "password", "code", "verify your", "cvv",
                           "card number"],
    "impersonation": ["bisp", "benazir", "ehsaas", "8171", "hbl", "jazzcash", "easypaisa",
                      "meezan", "fbr", "nadra", "state bank", "pta"],
}


@lru_cache(maxsize=None)
def _cue(w: str) -> re.Pattern:
    """Whole-word cue match, so 'rs' does not fire inside 'orders' or 'won' inside 'wonderful'."""
    end = r"s?(?![a-z])" if len(w) <= 4 and w[-1].isalnum() else ""
    return re.compile(rf"(?<![a-z0-9]){re.escape(w)}{end}")


def check_message(text: str, model: dict | None = None) -> dict:
    urls = list(dict.fromkeys(u.rstrip(".,;:!?)") for u in URL_RE.findall(text)))[:10]
    links = [check_url(u, model) for u in urls]
    low = text.lower()
    cues = {k: [w.strip() for w in v if _cue(w.strip()).search(low)] for k, v in TEXT_CUES.items()}
    cues = {k: v for k, v in cues.items() if v}
    text_score = min(0.18 * len(cues) + 0.04 * sum(len(v) for v in cues.values()), 0.7)
    link_score = max((ln["risk"] for ln in links), default=0.0)
    risk = round(1 - (1 - link_score) * (1 - text_score), 4)
    verdict = "dangerous" if risk >= 0.8 else "suspicious" if risk >= 0.4 else "likely_safe"
    labels = {"urgency": "Pushes you to act fast", "reward": "Promises money or a prize",
              "credential_request": "Asks for a code, PIN, CNIC or password",
              "impersonation": "Claims to be from a bank, wallet or government scheme"}
    return dict(risk=risk, verdict=verdict, links=links,
                signals=[dict(kind=k, label=labels[k], matched=v) for k, v in cues.items()])

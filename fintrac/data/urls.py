"""Labelled URL corpus for the link checker — SYNTHETIC.

Legitimate links are built on real, well-known domains with realistic paths
(including hard cases: long tracking queries, login pages, free-hosted project
sites, marketing short links). Scam links are generated from techniques
documented in public phishing reports: brand-in-subdomain, typosquatting,
look-alike characters, raw IPs, abused TLDs, free hosting, shorteners, '@'
tricks and APK downloads, plus "clean-looking" scam domains as hard cases.
Because both classes come from a generator, scores on this corpus measure how
well the model learns these techniques, not real-world accuracy.
"""
from __future__ import annotations

import numpy as np

LEGIT_DOMAINS = [
    "hbl.com", "meezanbank.com", "ubldigital.com", "mcb.com.pk", "bankalfalah.com",
    "jazzcash.com.pk", "easypaisa.com.pk", "sadapay.pk", "nayapay.com", "bisp.gov.pk",
    "fbr.gov.pk", "nadra.gov.pk", "sbp.org.pk", "google.com", "youtube.com", "wikipedia.org",
    "github.com", "dawn.com", "geo.tv", "thenews.com.pk", "linkedin.com", "stackoverflow.com",
    "bbc.com", "uok.edu.pk", "hec.gov.pk", "olx.com.pk", "zameen.com", "foodpanda.pk",
    "careem.com", "daraz.pk", "amazon.com", "microsoft.com", "apple.com", "paypal.com",
    "netflix.com", "facebook.com", "instagram.com", "whatsapp.com", "x.com", "reddit.com",
    "medium.com", "coursera.org", "kaggle.com", "python.org", "pypi.org", "nust.edu.pk",
    "lums.edu.pk", "pakwheels.com", "telenor.com.pk", "jazz.com.pk", "ptcl.com.pk",
    "khaadi.com", "gulahmedshop.com", "sapphireonline.pk", "arynews.tv", "tribune.com.pk",
]
SUBS = ["www", "www", "www", "", "m", "online", "help", "support", "accounts", "blog", "docs"]
PATHS = ["", "/", "/about", "/contact", "/products/{w}", "/news/{y}/{n}/{w}-{w}",
         "/login", "/signin", "/account/settings", "/help/{w}", "/search?q={w}+{w}",
         "/watch?v={id}", "/{w}/{w}", "/p/{id}", "/en/personal/{w}", "/careers",
         "/promo/{w}?utm_source=sms&utm_medium=campaign&utm_campaign={w}{n}",
         "/s/{id}", "/docs/{w}/{w}.html", "/items/{n}?ref={w}&pos={n}"]
WORDS = ["savings", "cards", "loan", "home", "remit", "travel", "student", "offers", "mobile",
         "electricity", "budget", "cricket", "weather", "python", "careers", "admission",
         "results", "summer", "eid", "sale", "insurance", "kids", "data", "report", "guide"]
SCAM_TLDS = ["xyz", "top", "icu", "online", "site", "live", "info", "click", "link", "shop",
             "buzz", "cc", "tk", "rest", "sbs"]
FREE = ["web.app", "firebaseapp.com", "000webhostapp.com", "blogspot.com", "weebly.com",
        "netlify.app", "pages.dev", "github.io", "wixsite.com"]
SHORT = ["bit.ly", "tinyurl.com", "cutt.ly", "rb.gy", "is.gd", "t.ly"]
BAIT = ["login", "verify", "secure", "update", "kyc", "reward", "bonus", "claim", "account",
        "unlock", "support", "refund", "gift", "prize", "wallet", "confirm", "inaam"]
BRANDS = ["hbl", "meezanbank", "ubl", "mcb", "bankalfalah", "jazzcash", "easypaisa", "sadapay",
          "nayapay", "bisp", "fbr", "nadra", "paypal", "google", "microsoft", "apple", "amazon",
          "facebook", "instagram", "whatsapp", "daraz", "netflix", "binance"]
HOMO = {"o": "0", "l": "1", "i": "1", "e": "3", "a": "4", "s": "5"}


def _fill(rng, t):
    while "{" in t:
        t = (t.replace("{w}", str(rng.choice(WORDS)), 1).replace("{y}", str(rng.integers(2019, 2027)), 1)
             .replace("{n}", str(rng.integers(1, 9999)), 1)
             .replace("{id}", "".join(rng.choice(list("abcdefghijkmnpqrstuvwxyzABCDEFGH23456789"), 10)), 1))
    return t


def legit(rng) -> str:
    r = rng.random()
    if r < 0.05:
        return f"https://{rng.choice(SHORT)}/{_fill(rng, '{id}')[:7]}"           # marketing link
    if r < 0.09:
        return f"https://{rng.choice(WORDS)}-{rng.choice(WORDS)}.{rng.choice(['github.io', 'netlify.app', 'pages.dev'])}/"
    dom = str(rng.choice(LEGIT_DOMAINS))
    sub = str(rng.choice(SUBS))
    host = f"{sub}.{dom}" if sub else dom
    scheme = "https" if rng.random() < 0.96 else "http"
    return f"{scheme}://{host}{_fill(rng, str(rng.choice(PATHS)))}"


def scam(rng) -> str:
    b, w = str(rng.choice(BRANDS)), str(rng.choice(BAIT))
    tld = str(rng.choice(SCAM_TLDS))
    tech = rng.integers(0, 11)
    sch = "http" if rng.random() < 0.35 else "https"
    path = _fill(rng, str(rng.choice(["/", "/login", "/verify/{id}", "/{w}/index.php", "/kyc?id={id}",
                                      "/claim?token={id}", "/secure/update", "/auth/{id}/session"])))
    if tech == 0:   # brand as subdomain of an unrelated domain
        return f"{sch}://{b}.{w}-{rng.choice(['online', 'portal', 'service', 'pk'])}.{tld}{path}"
    if tech == 1:   # typosquat
        s = list(b)
        k = rng.integers(0, len(s))
        s[k] = HOMO.get(s[k], s[k] + s[k])
        return f"{sch}://{''.join(s)}.{rng.choice(['com', tld, 'net'])}{path}"
    if tech == 2:   # brand + bait word in hyphenated domain
        return f"{sch}://{b}-{w}{rng.choice(['', '-pk', '24', '-online'])}.{rng.choice(['com', tld])}{path}"
    if tech == 3:   # raw IP
        ip = ".".join(str(rng.integers(1, 255)) for _ in range(4))
        port = rng.choice(["", ":8080", ":8443"])
        return f"http://{ip}{port}/{b}/{w}.html"
    if tech == 4:   # free hosting
        return f"https://{b}-{w}{rng.integers(1, 99)}.{rng.choice(FREE)}{path}"
    if tech == 5:   # shortener in a scam SMS
        return f"{rng.choice(['https://', 'http://', ''])}{rng.choice(SHORT)}/{b[:3]}{w[:3]}{rng.integers(10, 99)}"
    if tech == 6:   # '@' trick
        return f"http://{b}.com@{rng.choice(WORDS)}-{w}.{tld}/{w}"
    if tech == 7:   # APK download
        return f"{sch}://{rng.choice(WORDS)}{rng.integers(1, 99)}.{tld}/download/{b}_{w}.apk"
    if tech == 8:   # punycode look-alike
        return f"https://xn--{b[:4]}{rng.integers(0, 9)}-{rng.choice(['qva', 'b9a', '9ta'])}.com{path}"
    if tech == 9:   # govt scheme bait (BISP / Ehsaas)
        return f"{sch}://{rng.choice(['bisp', 'ehsaas', 'benazir'])}{rng.choice(['8171', '-program', '-cash'])}.{rng.choice(['online', 'com', tld, 'pk.' + tld])}{path}"
    # clean-looking scam domain: hard case
    return f"https://{rng.choice(WORDS)}{rng.choice(['pay', 'cash', 'care', 'hub'])}.com/{rng.choice(['claim', 'start', 'offer'])}"


def corpus(n_legit=7000, n_scam=4000, seed=11):
    rng = np.random.default_rng(seed)
    rows = [(legit(rng), 0) for _ in range(n_legit)] + [(scam(rng), 1) for _ in range(n_scam)]
    return list(dict.fromkeys(rows))

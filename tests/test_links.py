"""Scam-link and scam-message checker: verdicts, reasons and offline operation."""
import socket

import pytest

from fintrac.links import check_message, check_url, registered_domain

OFFICIAL = ["https://www.hbl.com/personal/cards", "https://jazzcash.com.pk", "https://easypaisa.com.pk/",
            "https://www.meezanbank.com/login", "https://accounts.google.com/signin", "https://sbp.org.pk"]

RISKY = [  # (url, text that must appear in one of the reasons)
    ("https://jazzcassh.com/claim?token=88", "small spelling change"),
    ("https://paypa1.com/signin", "small spelling change"),
    ("http://hbl-verify-account.xyz/login", "Mentions HBL but is not on hbl.com"),
    ("https://meezanbank.secure-update.online/login", "is not on meezanbank.com"),
    ("http://192.168.10.4:8080/meezan/update.html", "raw IP address"),
    ("http://hbl.com@secure-login.xyz/verify", "is not on hbl.com"),
    ("https://xn--hbl0-qva.com/login", "punycode"),
    ("http://reward12.top/download/jazzcash_bonus.apk", "cheap and often abused"),
    ("bit.ly/bisp8171", "shortened link"),
    ("https://easypaisa-reward.web.app/claim", "is not on easypaisa.com.pk"),
]


@pytest.mark.parametrize("url", OFFICIAL)
def test_official_domains_are_likely_safe(url):
    """Official bank, wallet and government domains are rated likely_safe with an 'official domain' reason."""
    r = check_url(url)
    assert r["verdict"] == "likely_safe" and r["risk"] < 0.4
    assert "official domain" in r["reasons"][0]


@pytest.mark.parametrize("url,reason", RISKY)
def test_scam_techniques_are_flagged_with_reason(url, reason):
    """Typosquats, brand mismatch, raw IPs, '@' tricks, punycode, APKs and shorteners are flagged with the right reason."""
    r = check_url(url)
    assert r["verdict"] in {"suspicious", "dangerous"}
    assert any(reason in x for x in r["reasons"]), r["reasons"]


def test_at_sign_trick_detected():
    """A URL whose real host hides behind '@' is parsed to the real host and flagged."""
    r = check_url("http://hbl.com@secure-login.xyz/verify")
    assert r["host"] == "secure-login.xyz" and r["features"]["has_at"] == 1.0


def test_registered_domain_handles_two_level_tlds():
    """Registered domain keeps the label before .com.pk / .gov.pk style suffixes."""
    assert registered_domain("online.jazzcash.com.pk") == "jazzcash.com.pk"
    assert registered_domain("www.bisp.gov.pk") == "bisp.gov.pk"
    assert registered_domain("a.b.example.com") == "example.com"


def test_message_extracts_urls_with_and_without_scheme():
    """check_message finds links written with a scheme, with www., and as bare domains."""
    r = check_message("Visit https://hbl-bonus.xyz/claim or www.daraz.pk/orders or bisp8171-online.xyz/claim now.")
    assert [x["url"] for x in r["links"]] == ["https://hbl-bonus.xyz/claim", "www.daraz.pk/orders",
                                             "bisp8171-online.xyz/claim"]
    assert r["links"][1]["verdict"] == "likely_safe"


def test_message_detects_roman_urdu_prize_and_otp_cues():
    """A Roman-Urdu BISP prize SMS asking for CNIC and OTP is dangerous with all four cue types."""
    r = check_message("BISP 8171: Mubarak ho! Aap ki Rs. 25,000 ki raqam mil gayi hai. Foran claim karein "
                      "bisp8171-online.xyz/claim apna CNIC aur OTP bhejein.")
    kinds = {s["kind"]: s["matched"] for s in r["signals"]}
    assert r["verdict"] == "dangerous"
    assert set(kinds) == {"urgency", "reward", "credential_request", "impersonation"}
    assert {"otp", "cnic"} <= set(kinds["credential_request"]) and "mubarak" in kinds["reward"]


def test_message_without_cues_is_safe():
    """An ordinary message with no links and no scam cues is likely_safe."""
    r = check_message("Orders shipped. Meeting moved to 5pm, wonderful work on the shopping app.")
    assert r == {"risk": 0.0, "verdict": "likely_safe", "links": [], "signals": []}


def test_checker_makes_no_network_calls(monkeypatch):
    """The checker reads only the URL text: it works with all sockets disabled."""
    def boom(*a, **k):
        raise AssertionError("network access attempted")
    monkeypatch.setattr(socket, "socket", boom)
    monkeypatch.setattr(socket, "create_connection", boom)
    monkeypatch.setattr(socket, "getaddrinfo", boom)
    assert check_url("http://hbl-verify-account.xyz/login")["verdict"] == "dangerous"
    assert check_message("Rs 5000 inaam! foran claim karein bit.ly/abc12")["links"]

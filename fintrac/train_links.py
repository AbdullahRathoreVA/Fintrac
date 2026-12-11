"""Train and evaluate the scam-link model.  python -m fintrac.train_links

Split is grouped by registered domain, so no domain appears in both training
and test (otherwise the model could memorise domains rather than techniques).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler

from .data.urls import corpus
from .links import LINK_FEATURES, check_message, check_url, url_features

ART = Path(__file__).resolve().parents[1] / "artifacts"
THRESHOLDS = {"suspicious": 0.4, "dangerous": 0.8}


def main() -> dict:
    rows = corpus()
    urls = [u for u, _ in rows]
    y = np.array([lab for _, lab in rows])
    feats = [url_features(u) for u in urls]
    X = np.array([[f[k] for k in LINK_FEATURES] for f, _ in feats])
    groups = [ev["domain"] for _, ev in feats]
    tr, te = next(GroupShuffleSplit(1, test_size=0.25, random_state=3).split(X, y, groups))
    sc = StandardScaler().fit(X[tr])
    lr = LogisticRegression(max_iter=2000, class_weight="balanced").fit(sc.transform(X[tr]), y[tr])
    spec = dict(features=LINK_FEATURES, mean=sc.mean_.tolist(), scale=np.where(sc.scale_ == 0, 1, sc.scale_).tolist(),
                coef=lr.coef_[0].tolist(), intercept=float(lr.intercept_[0]), thresholds=THRESHOLDS)
    (ART / "models").mkdir(parents=True, exist_ok=True)
    (ART / "models" / "links.json").write_text(json.dumps(spec, indent=1))

    p = np.array([check_url(urls[i], spec)["risk"] for i in te])
    yt = y[te]
    pred = p >= THRESHOLDS["suspicious"]
    rep = dict(
        corpus=dict(urls=len(urls), legit=int((y == 0).sum()), scam=int(y.sum()),
                    train=len(tr), test=len(te), split="grouped by registered domain",
                    shared_domains_train_test=len({groups[i] for i in tr} & {groups[i] for i in te})),
        test=dict(pr_auc=float(average_precision_score(yt, p)), roc_auc=float(roc_auc_score(yt, p)),
                  precision=float(precision_score(yt, pred)), recall=float(recall_score(yt, pred)),
                  f1=float(f1_score(yt, pred)), fpr=float(((pred == 1) & (yt == 0)).sum() / (yt == 0).sum())),
        weights=sorted(({"feature": k, "coef": float(c)} for k, c in zip(LINK_FEATURES, lr.coef_[0])),
                       key=lambda d: -abs(d["coef"])),
        examples=[check_url(u, spec) | {"features": None} for u in [
            "https://www.hbl.com/personal/cards", "http://hbl-verify-account.xyz/login",
            "https://jazzcash.com.pk", "https://jazzcassh.com/claim?token=88",
            "bit.ly/bisp8171", "http://192.168.10.4:8080/meezan/update.html"]],
        message_example=check_message(
            "BISP 8171: Mubarak ho! Aap ki Rs. 25,000 ki raqam mil gayi hai. Foran claim karein "
            "http://bisp8171-online.xyz/claim apna CNIC aur OTP bhejein."),
    )
    (ART / "reports" / "links_metrics.json").write_text(json.dumps(rep, indent=2))
    print(json.dumps(rep["corpus"] | rep["test"], indent=1))
    return rep


if __name__ == "__main__":
    main()

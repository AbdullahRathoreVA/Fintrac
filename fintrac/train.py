"""End-to-end experiment: data -> EDA -> leakage checks -> models -> evaluation -> export.

    python -m fintrac.train            # ~2 minutes on a laptop CPU

Writes artifacts/models/*.json (what the API serves), artifacts/reports/*.json
(every number quoted in the report) and artifacts/figures/*.png.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import xgboost as xgb  # noqa: E402
from sklearn.calibration import calibration_curve  # noqa: E402
from sklearn.ensemble import IsolationForest, RandomForestClassifier  # noqa: E402
from sklearn.isotonic import IsotonicRegression  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import (average_precision_score, brier_score_loss,  # noqa: E402
                             confusion_matrix, precision_recall_curve, roc_auc_score)
from sklearn.model_selection import GroupShuffleSplit, train_test_split  # noqa: E402
from sklearn.preprocessing import StandardScaler  # noqa: E402

from .data.synth import START, simulate  # noqa: E402
from .engine.models import GradientBoostedTrees, IsolationForestModel  # noqa: E402
from .features import build_features  # noqa: E402
from .schema import FEATURE_LABELS, FEATURES, ID_COLUMNS, LABEL_COLUMNS  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "artifacts"
SEED = 42
TRAIN_END, VAL_END = 80, 100          # day boundaries of the temporal split
CAPACITIES = [10, 25, 50, 100]        # analyst reviews per day
DEFAULT_CAPACITY = 25
XGB_PARAMS = dict(n_estimators=250, max_depth=4, learning_rate=0.08, subsample=0.8,
                  colsample_bytree=0.8, min_child_weight=2, eval_metric="aucpr",
                  tree_method="hist", random_state=SEED, n_jobs=4)


# --------------------------------------------------------------------- metrics
def ece(y, p, bins=10) -> float:
    edges = np.quantile(p, np.linspace(0, 1, bins + 1))
    idx = np.clip(np.searchsorted(edges, p, side="right") - 1, 0, bins - 1)
    return float(sum(abs(y[idx == b].mean() - p[idx == b].mean()) * (idx == b).mean()
                     for b in range(bins) if (idx == b).any()))


def threshold_for_capacity(p, days, capacity) -> float:
    k = int(round(capacity * days))
    return float(np.sort(p)[::-1][min(k, len(p) - 1)])


def at_threshold(y, p, thr, days) -> dict:
    pred = p > thr
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    prec = tp / max(tp + fp, 1)
    rec = tp / max(tp + fn, 1)
    return dict(threshold=float(thr), tp=int(tp), fp=int(fp), fn=int(fn), tn=int(tn),
                precision=float(prec), recall=float(rec),
                f1=float(2 * prec * rec / max(prec + rec, 1e-12)),
                fpr=float(fp / max(fp + tn, 1)), alerts_per_day=float(pred.sum() / days))


# ------------------------------------------------------------------ exporters
def export_xgb(model: xgb.XGBClassifier, X_probe: np.ndarray) -> dict:
    booster = model.get_booster()
    trees = []
    for dump in booster.get_dump(dump_format="json", with_stats=True):
        nodes = {}

        def walk(n):
            nodes[n["nodeid"]] = n
            for ch in n.get("children", []):
                walk(ch)
        walk(json.loads(dump))
        size = max(nodes) + 1
        t = dict(feat=[-1] * size, thr=[0.0] * size, left=[-1] * size, right=[-1] * size,
                 value=[0.0] * size, cover=[0.0] * size)
        for i, n in nodes.items():
            t["cover"][i] = float(n["cover"])
            if "leaf" in n:
                t["value"][i] = float(n["leaf"])
            else:
                t["feat"][i] = FEATURES.index(n["split"]) if n["split"] in FEATURES \
                    else int(n["split"].lstrip("f"))
                t["thr"][i] = float(n["split_condition"])
                t["left"][i], t["right"][i] = n["yes"], n["no"]
        trees.append(t)
    spec = dict(base_margin=0.0, trees=trees, n_features=len(FEATURES))
    # base margin = library margin minus the sum of leaves (version-proof)
    m_lib = model.predict(X_probe[:50], output_margin=True)
    m_ours = GradientBoostedTrees(spec).margin(X_probe[:50])
    spec["base_margin"] = float(np.mean(m_lib - m_ours))
    return spec


def export_iforest(model: IsolationForest) -> dict:
    trees = []
    for est, feats in zip(model.estimators_, model.estimators_features_):
        tr = est.tree_
        trees.append(dict(features=[int(f) for f in feats], feat=tr.feature.tolist(),
                          thr=tr.threshold.tolist(), left=tr.children_left.tolist(),
                          right=tr.children_right.tolist(), n=tr.n_node_samples.tolist()))
    return dict(trees=trees, max_samples=int(model.max_samples_))


def save_json(obj, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":")))


# ------------------------------------------------------------------- pipeline
def main():
    t_start = time.time()
    rep: dict = {}
    data_path = ART / "data" / "transactions.csv.gz"
    df = simulate()
    data_path.parent.mkdir(parents=True, exist_ok=True)
    X = build_features(df)
    y = df["is_fraud"].to_numpy()
    day = ((pd.to_datetime(df["ts"]) - START) / pd.Timedelta(days=1)).astype(int).to_numpy()

    # ---------------------------------------------------------------- EDA
    rep["dataset"] = dict(
        name="FinTrac-Synth v1 (synthetic)", rows=int(len(df)), customers=int(df.customer_id.nunique()),
        merchants=int(df.merchant_id.nunique()), devices=int(df.device_id.nunique()),
        days=int(day.max() + 1), fraud=int(y.sum()), fraud_rate=float(y.mean()),
        imbalance_ratio=float((1 - y.mean()) / y.mean()),
        missing_values={c: int(v) for c, v in df.isna().sum().items() if v},
        by_scenario=df.loc[y == 1, "scenario"].value_counts().to_dict(),
        amount_pkr=dict(legit_median=float(df.amount[y == 0].median()),
                        fraud_median=float(df.amount[y == 1].median())),
        fraud_by_channel={k: float(v) for k, v in df.groupby("channel").is_fraud.mean().items()},
    )
    _eda_figures(df, X, y)

    # ------------------------------------------------------ temporal split
    tr, va, te = day < TRAIN_END, (day >= TRAIN_END) & (day < VAL_END), day >= VAL_END
    days_va, days_te = VAL_END - TRAIN_END, int(day.max() + 1) - VAL_END
    Xtr, Xva, Xte = X[tr].to_numpy(), X[va].to_numpy(), X[te].to_numpy()
    ytr, yva, yte = y[tr], y[va], y[te]
    rep["split"] = dict(scheme="temporal", train_days=[0, TRAIN_END - 1],
                        validation_days=[TRAIN_END, VAL_END - 1], test_days=[VAL_END, int(day.max())],
                        rows=dict(train=int(tr.sum()), validation=int(va.sum()), test=int(te.sum())),
                        fraud=dict(train=int(ytr.sum()), validation=int(yva.sum()), test=int(yte.sum())),
                        customers_in_train_and_test=int(len(set(df.customer_id[tr]) & set(df.customer_id[te]))))

    # -------------------------------------------------------------- models
    spw = float((ytr == 0).sum() / max(ytr.sum(), 1))       # from training fold only
    scaler = StandardScaler().fit(Xtr)
    lr = LogisticRegression(class_weight="balanced", max_iter=3000)
    lr.fit(scaler.transform(Xtr), ytr)
    rf = RandomForestClassifier(n_estimators=300, max_depth=12, min_samples_leaf=3,
                                class_weight="balanced_subsample", n_jobs=4, random_state=SEED)
    rf.fit(Xtr, ytr)
    gbm = xgb.XGBClassifier(scale_pos_weight=spw, **XGB_PARAMS).fit(Xtr, ytr)
    ifo = IsolationForest(n_estimators=150, max_samples=256, random_state=SEED).fit(Xtr)

    raw = {
        "Logistic Regression": lambda A: lr.predict_proba(scaler.transform(A))[:, 1],
        "Random Forest": lambda A: rf.predict_proba(A)[:, 1],
        "XGBoost": lambda A: gbm.predict_proba(A)[:, 1],
        "Isolation Forest (unsupervised)": lambda A: -ifo.score_samples(A),
    }
    results, calib, curves = {}, {}, {}
    for name, f in raw.items():
        pva, pte = f(Xva), f(Xte)
        iso = IsotonicRegression(out_of_bounds="clip", y_min=0, y_max=1).fit(pva, yva)
        cva, cte = iso.predict(pva), iso.predict(pte)
        thr = threshold_for_capacity(pva, days_va, DEFAULT_CAPACITY)
        res = dict(pr_auc=float(average_precision_score(yte, pte)),
                   roc_auc=float(roc_auc_score(yte, pte)),
                   brier_calibrated=float(brier_score_loss(yte, cte)),
                   ece_calibrated=float(ece(yte, cte)),
                   ece_raw=float(ece(yte, np.clip(pte, 0, 1))) if name != "Isolation Forest (unsupervised)" else None,
                   at_capacity=at_threshold(yte, pte, thr, days_te))
        results[name], calib[name] = res, (iso, pva, pte, cte)
        curves[name] = precision_recall_curve(yte, pte)
    rep["models"] = results
    rep["class_weighting"] = dict(scale_pos_weight=spw, note="computed on the training fold only")

    # --------------------------------------------- workload-driven thresholds
    iso_x = calib["XGBoost"][0]
    cva, cte = calib["XGBoost"][1], calib["XGBoost"][2]     # raw scores rank alerts
    rep["workload"] = []
    for cap in CAPACITIES:
        thr = threshold_for_capacity(cva, days_va, cap)
        rep["workload"].append(dict(capacity_per_day=cap, **at_threshold(yte, cte, thr, days_te)))
    thr_default = threshold_for_capacity(cva, days_va, DEFAULT_CAPACITY)
    pred = cte > thr_default
    sc = df.loc[te, "scenario"].to_numpy()
    rep["recall_by_scenario"] = {s: float(pred[sc == s].mean()) for s in np.unique(sc) if s != "legit"}

    # ------------------------------------------------------- leakage study
    rep["leakage"] = _leakage_study(df, X, y, day, spw)

    # ------------------------------------------------------------ export
    spec_x = export_xgb(gbm, Xte)
    spec_i = export_iforest(ifo)
    models = ART / "models"
    save_json(spec_x, models / "xgb.json")
    save_json(spec_i, models / "iforest.json")
    save_json(dict(mean=scaler.mean_.tolist(), scale=scaler.scale_.tolist(),
                   coef=lr.coef_[0].tolist(), intercept=float(lr.intercept_[0])), models / "logreg.json")
    ifo_tr = -ifo.score_samples(Xtr)
    risk_bands = dict(critical=float(threshold_for_capacity(cva, days_va, 5)),
                      high=thr_default,
                      medium=float(threshold_for_capacity(cva, days_va, 100)))
    meta = dict(features=FEATURES, labels=FEATURE_LABELS, version="1.0.0",
                trained_at=pd.Timestamp.now("UTC").strftime("%Y-%m-%d"),
                calibration=dict(x=iso_x.X_thresholds_.tolist(), y=iso_x.y_thresholds_.tolist()),
                thresholds=risk_bands, threshold_scale="raw XGBoost score",
                default_capacity=DEFAULT_CAPACITY,
                anomaly_percentiles=np.percentile(ifo_tr, np.arange(0, 101)).tolist(),
                feature_median_legit=np.median(Xtr[ytr == 0], axis=0).tolist())
    save_json(meta, models / "meta.json")

    # parity + latency of the serving engine
    eng = GradientBoostedTrees(spec_x)
    m_lib = gbm.predict(Xte[:500], output_margin=True)
    rep["engine_parity"] = dict(
        max_abs_margin_diff=float(np.max(np.abs(eng.margin(Xte[:500]) - m_lib))),
        iforest_max_abs_diff=float(np.max(np.abs(IsolationForestModel(spec_i).score_samples(Xte[:200])
                                                  - ifo.score_samples(Xte[:200])))))
    rep["latency_ms"] = _latency(eng, IsolationForestModel(spec_i), gbm, Xte)
    rep["global_importance"] = _importance(gbm, Xte, yte)

    _figures(curves, calib, yte, cte, thr_default, rep)
    _curves_json(curves, calib, yte)
    df.to_csv(data_path, index=False, compression="gzip")
    _demo_slice(df, X, te, spec_x, spec_i, meta)
    rep["runtime_seconds"] = round(time.time() - t_start, 1)
    save_json(rep, ART / "reports" / "metrics.json")
    (ART / "reports" / "metrics.pretty.json").write_text(json.dumps(rep, indent=2))
    print(json.dumps({k: rep[k] for k in ("models", "workload", "leakage", "latency_ms")}, indent=1))


def _leakage_study(df, X, y, day, spw) -> dict:
    """Same model, three ways of splitting, plus a deliberately leaky feature."""
    def fit_eval(Xa, ya, Xb, yb):
        m = xgb.XGBClassifier(scale_pos_weight=spw, **{**XGB_PARAMS, "n_estimators": 150})
        m.fit(Xa, ya)
        return float(average_precision_score(yb, m.predict_proba(Xb)[:, 1]))
    out = {}
    tr, te = day < VAL_END, day >= VAL_END
    out["temporal_split_pr_auc"] = fit_eval(X[tr], y[tr], X[te], y[te])
    a, b = train_test_split(np.arange(len(X)), test_size=float(te.mean()), stratify=y, random_state=SEED)
    out["random_split_pr_auc"] = fit_eval(X.iloc[a], y[a], X.iloc[b], y[b])
    g = GroupShuffleSplit(1, test_size=0.2, random_state=SEED)
    a, b = next(g.split(X, y, df["customer_id"]))
    out["customer_disjoint_split_pr_auc"] = fit_eval(X.iloc[a], y[a], X.iloc[b], y[b])
    leaky = X.copy()   # fraud rate of the customer computed over ALL time = future info
    leaky["customer_fraud_rate"] = df.groupby("customer_id").is_fraud.transform("mean")
    out["with_leaky_customer_fraud_rate_pr_auc"] = fit_eval(leaky[tr], y[tr], leaky[te], y[te])
    out["excluded_columns"] = ID_COLUMNS + LABEL_COLUMNS
    out["id_or_label_columns_in_features"] = [c for c in FEATURES if c in ID_COLUMNS + LABEL_COLUMNS]
    return out


def _latency(eng, ifo_eng, gbm, Xte) -> dict:
    x = Xte[:1]
    def bench(f, n):
        f()
        t = time.perf_counter()
        for _ in range(n):
            f()
        return (time.perf_counter() - t) / n * 1000
    return dict(engine_score_single=bench(lambda: eng.predict_proba(x), 200),
                engine_treeshap_single=bench(lambda: eng.shap(x[0]), 20),
                engine_iforest_single=bench(lambda: ifo_eng.score_samples(x), 50),
                xgboost_library_single=bench(lambda: gbm.predict_proba(x), 200),
                xgboost_library_batch_1000_per_txn=bench(lambda: gbm.predict_proba(Xte[:1000]), 20) / 1000)


def _importance(gbm, Xte, yte) -> list:
    sample = np.vstack([Xte[yte == 1], Xte[yte == 0][:3000]])
    contrib = gbm.get_booster().predict(xgb.DMatrix(sample, feature_names=None), pred_contribs=True)
    imp = np.abs(contrib[:, :-1]).mean(0)
    order = np.argsort(imp)[::-1][:12]
    return [dict(feature=FEATURES[i], label=FEATURE_LABELS[FEATURES[i]], mean_abs_shap=float(imp[i]))
            for i in order]


def _demo_slice(df, X, te, spec_x, spec_i, meta):
    """Customers for the live dashboard: every test-period fraud victim plus a
    random sample, with full history so features can be recomputed online.
    Scores come from features rebuilt on this slice alone, so the API (which
    only holds the slice) reproduces every stored score exactly."""
    rng = np.random.default_rng(SEED)
    victims = set(df.customer_id[te & (df.is_fraud == 1)])
    others = rng.choice(sorted(set(df.customer_id) - victims), 260, replace=False)
    keep = df.customer_id.isin(victims | set(others))
    d = df[keep].copy()
    eng, ifo = GradientBoostedTrees(spec_x), IsolationForestModel(spec_i)
    from .engine.models import Isotonic
    cal = Isotonic(meta["calibration"])
    Xd = build_features(d).to_numpy()[te[keep.to_numpy()]]
    d["score"], d["risk"], d["anomaly_pct"] = np.nan, np.nan, np.nan
    raw = eng.predict_proba(Xd)
    d.loc[keep & te, "score"] = raw
    d.loc[keep & te, "risk"] = cal(raw)
    pct = np.searchsorted(meta["anomaly_percentiles"], -ifo.score_samples(Xd))
    d.loc[keep & te, "anomaly_pct"] = np.clip(pct, 0, 100)
    d.to_csv(ART / "data" / "demo_transactions.csv.gz", index=False, compression="gzip")


def _curves_json(curves, calib, yte):
    """Down-sampled curve points so the dashboard can draw interactive charts."""
    out = {"pr": {}, "calibration": {}}
    grid = np.linspace(0, 1, 51)
    for name, (p, r, _) in curves.items():
        # interpolated precision: best precision achievable at recall >= each grid point
        best = [float(p[r >= g].max()) if (r >= g).any() else 0.0 for g in grid]
        out["pr"][name] = [[round(float(g), 4), round(b, 4)] for g, b in zip(grid, best)]
    for name in ("XGBoost", "Logistic Regression"):
        for tag, p in (("raw", np.clip(calib[name][2], 0, 1)), ("calibrated", calib[name][3])):
            fy, fx = calibration_curve(yte, p, n_bins=8, strategy="quantile")
            out["calibration"][f"{name} ({tag})"] = [[float(a), float(b)] for a, b in zip(fx, fy)]
    save_json(out, ART / "reports" / "curves.json")


# -------------------------------------------------------------------- figures
def _eda_figures(df, X, y):
    fig_dir = ART / "figures"
    fig_dir.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(1, 3, figsize=(13, 3.6))
    ax[0].bar(["Legitimate", "Fraud"], [int((y == 0).sum()), int(y.sum())], color=["#64748b", "#e11d48"])
    ax[0].set_yscale("log"); ax[0].set_title("Class balance (log scale)")
    for lab, c in [(0, "#64748b"), (1, "#e11d48")]:
        ax[1].hist(np.log10(df.amount[y == lab]), bins=60, density=True, alpha=0.6, color=c,
                   label=["Legitimate", "Fraud"][lab])
    ax[1].set_title("Amount (log10 PKR)"); ax[1].legend()
    hr = pd.to_datetime(df.ts).dt.hour
    ax[2].plot(df.groupby(hr).is_fraud.mean() * 100, marker="o", color="#e11d48")
    ax[2].set_title("Fraud rate by hour (%)"); ax[2].set_xlabel("Hour")
    fig.tight_layout(); fig.savefig(fig_dir / "eda_overview.png", dpi=160); plt.close(fig)
    fig, ax = plt.subplots(figsize=(6.5, 3.6))
    df[y == 1].scenario.value_counts().plot.barh(ax=ax, color="#7c3aed")
    ax.set_title("Fraud transactions by typology"); fig.tight_layout()
    fig.savefig(fig_dir / "eda_typologies.png", dpi=160); plt.close(fig)


def _figures(curves, calib, yte, cte, thr, rep):
    fd = ART / "figures"
    fig, ax = plt.subplots(figsize=(6.5, 4.6))
    for name, (p, r, _) in curves.items():
        ax.plot(r, p, label=f"{name} (AP={rep['models'][name]['pr_auc']:.3f})")
    ax.axhline(yte.mean(), ls="--", color="grey", lw=1, label="No-skill baseline")
    ax.set_xlabel("Recall"); ax.set_ylabel("Precision"); ax.set_title("Precision-Recall curves (test period)")
    ax.legend(fontsize=8); fig.tight_layout(); fig.savefig(fd / "pr_curves.png", dpi=160); plt.close(fig)

    fig, ax = plt.subplots(figsize=(5.5, 4.6))
    raw = np.clip(calib["XGBoost"][2], 0, 1)
    for lab, p in [("XGBoost raw (class-weighted)", raw), ("XGBoost + isotonic", calib["XGBoost"][3])]:
        fy, fx = calibration_curve(yte, p, n_bins=8, strategy="quantile")
        ax.plot(fx, fy, marker="o", label=lab)
    ax.plot([0, 1], [0, 1], "--", color="grey"); ax.set_xscale("symlog", linthresh=0.01)
    ax.set_yscale("symlog", linthresh=0.01)
    ax.set_xlabel("Predicted probability"); ax.set_ylabel("Observed fraud rate")
    ax.set_title("Calibration (test period)"); ax.legend(fontsize=8); fig.tight_layout()
    fig.savefig(fd / "calibration.png", dpi=160); plt.close(fig)

    cm = confusion_matrix(yte, cte > thr)
    fig, ax = plt.subplots(figsize=(4.2, 3.6))
    ax.imshow(cm, cmap="Blues", norm=matplotlib.colors.LogNorm())
    for (i, j), v in np.ndenumerate(cm):
        ax.text(j, i, f"{v:,}", ha="center", va="center", fontsize=12)
    ax.set_xticks([0, 1], ["Not alerted", "Alerted"]); ax.set_yticks([0, 1], ["Legitimate", "Fraud"])
    ax.set_title(f"Confusion matrix ({DEFAULT_CAPACITY} reviews/day)"); fig.tight_layout()
    fig.savefig(fd / "confusion_matrix.png", dpi=160); plt.close(fig)

    w = rep["workload"]
    fig, ax = plt.subplots(figsize=(6, 3.8))
    caps = [r["capacity_per_day"] for r in w]
    ax.plot(caps, [r["precision"] for r in w], marker="o", label="Precision")
    ax.plot(caps, [r["recall"] for r in w], marker="s", label="Recall")
    ax.set_xscale("log"); ax.set_xticks(caps, [str(c) for c in caps])
    ax.set_xlabel("Analyst review capacity (alerts/day)"); ax.set_title("Threshold vs. review workload")
    ax.legend(); fig.tight_layout(); fig.savefig(fd / "workload.png", dpi=160); plt.close(fig)

    imp = rep["global_importance"][::-1]
    fig, ax = plt.subplots(figsize=(6.5, 4.2))
    ax.barh([r["label"] for r in imp], [r["mean_abs_shap"] for r in imp], color="#0ea5e9")
    ax.set_xlabel("Mean |SHAP| (log-odds)"); ax.set_title("Global feature influence (XGBoost)")
    fig.tight_layout(); fig.savefig(fd / "shap_importance.png", dpi=160); plt.close(fig)


if __name__ == "__main__":
    main()

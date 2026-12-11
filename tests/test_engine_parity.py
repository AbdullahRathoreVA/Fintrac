"""The NumPy serving engine must reproduce the training libraries exactly."""
import numpy as np
import pytest
import xgboost as xgb
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

from fintrac.engine.models import GradientBoostedTrees, IsolationForestModel, LogisticModel
from fintrac.schema import FEATURES
from fintrac.train import export_iforest, export_xgb

N_FEAT = len(FEATURES)


@pytest.fixture(scope="module")
def data():
    rng = np.random.default_rng(0)
    X = rng.normal(size=(1500, N_FEAT))
    X[:, 5:9] = rng.integers(0, 2, (1500, 4))          # some binary columns, like the real matrix
    y = ((X[:, 0] + 0.8 * X[:, 5] - X[:, 2] * X[:, 3] + rng.normal(0, 0.5, 1500)) > 1.2).astype(int)
    return X, y


@pytest.fixture(scope="module")
def gbm(data):
    X, y = data
    m = xgb.XGBClassifier(n_estimators=30, max_depth=4, learning_rate=0.2, tree_method="hist",
                          random_state=0, n_jobs=1).fit(X, y)
    return m, GradientBoostedTrees(export_xgb(m, X))


def test_xgb_margin_matches_library(data, gbm):
    """NumPy tree engine margin equals XGBoost output_margin (max abs diff < 1e-4)."""
    X, _ = data
    lib, eng = gbm
    diff = np.abs(eng.margin(X[:300]) - lib.predict(X[:300], output_margin=True))
    assert diff.max() < 1e-4


def test_xgb_probability_matches_library(data, gbm):
    """Engine fraud probability equals XGBoost predict_proba (max abs diff < 1e-5)."""
    X, _ = data
    lib, eng = gbm
    assert np.abs(eng.predict_proba(X[:300]) - lib.predict_proba(X[:300])[:, 1]).max() < 1e-5


def test_treeshap_matches_pred_contribs(data, gbm):
    """Exact TreeSHAP values equal XGBoost pred_contribs per feature (< 1e-4)."""
    X, _ = data
    lib, eng = gbm
    ref = lib.get_booster().predict(xgb.DMatrix(X[:25]), pred_contribs=True)
    for x, r in zip(X[:25], ref):
        phi, expected = eng.shap(x)
        assert np.abs(phi - r[:-1]).max() < 1e-4
        assert abs(expected - r[-1]) < 1e-4


def test_treeshap_is_additive(data, gbm):
    """SHAP values plus the expected value sum to the model margin (local accuracy)."""
    X, _ = data
    _, eng = gbm
    for x in X[:25]:
        phi, expected = eng.shap(x)
        assert abs(phi.sum() + expected - eng.margin(x)[0]) < 1e-4


def test_iforest_matches_sklearn(data):
    """NumPy Isolation Forest score_samples equals scikit-learn (< 1e-9)."""
    X, _ = data
    ifo = IsolationForest(n_estimators=40, max_samples=128, random_state=0).fit(X)
    eng = IsolationForestModel(export_iforest(ifo))
    assert np.abs(eng.score_samples(X[:300]) - ifo.score_samples(X[:300])).max() < 1e-9


def test_logistic_matches_sklearn(data):
    """NumPy logistic baseline equals scikit-learn predict_proba and its contributions sum to the logit."""
    X, y = data
    sc = StandardScaler().fit(X)
    lr = LogisticRegression(max_iter=2000).fit(sc.transform(X), y)
    eng = LogisticModel(dict(mean=sc.mean_.tolist(), scale=sc.scale_.tolist(),
                             coef=lr.coef_[0].tolist(), intercept=float(lr.intercept_[0])))
    assert np.abs(eng.predict_proba(X[:300]) - lr.predict_proba(sc.transform(X[:300]))[:, 1]).max() < 1e-9
    logit = lr.decision_function(sc.transform(X[:1]))[0]
    assert abs(eng.contributions(X[0]).sum() + eng.b - logit) < 1e-9

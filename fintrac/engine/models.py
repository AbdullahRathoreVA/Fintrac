"""Dependency-light inference engine (NumPy only).

Training uses scikit-learn and XGBoost; serving reads their exported JSON and
re-implements prediction here, so the API stays small enough for a free
serverless host. Every class is checked against the original library in
tests/test_engine_parity.py (scores and SHAP values match to ~1e-5).
"""
from __future__ import annotations

import math

import numpy as np


class GradientBoostedTrees:
    """XGBoost binary model: margin, probability and exact TreeSHAP."""

    def __init__(self, spec: dict):
        self.base = float(spec["base_margin"])
        self.trees = [{k: np.asarray(v, np.float32 if k == "thr" else None)
                       for k, v in t.items()} for t in spec["trees"]]
        self.n_features = int(spec["n_features"])
        self.expectation = sum(_tree_expectation(t) for t in self.trees)

    def _leaf(self, t, x32) -> int:
        n = 0
        while t["feat"][n] >= 0:
            n = t["left"][n] if x32[t["feat"][n]] < t["thr"][n] else t["right"][n]
        return n

    def margin(self, X: np.ndarray) -> np.ndarray:
        X32 = np.atleast_2d(X).astype(np.float32)
        return np.array([self.base + sum(t["value"][self._leaf(t, x)] for t in self.trees)
                         for x in X32])

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        return 1.0 / (1.0 + np.exp(-self.margin(X)))

    def shap(self, x: np.ndarray) -> tuple[np.ndarray, float]:
        """Exact TreeSHAP (Lundberg et al., 2018). Returns (phi, expected)."""
        x32 = np.asarray(x, dtype=np.float32)
        phi = np.zeros(self.n_features)
        expected = self.base + self.expectation
        for t in self.trees:
            _recurse(t, x32, phi, 0, [], 0, 1.0, 1.0, -1)
        return phi, expected


def _tree_expectation(t) -> float:
    def ev(n):
        if t["feat"][n] < 0:
            return float(t["value"][n])
        l, r = t["left"][n], t["right"][n]
        return (t["cover"][l] * ev(l) + t["cover"][r] * ev(r)) / t["cover"][n]
    return ev(0)


def _extend(path, depth, zf, of, fi):
    path.append([fi, zf, of, 1.0 if depth == 0 else 0.0])
    for i in range(depth - 1, -1, -1):
        path[i + 1][3] += of * path[i][3] * (i + 1) / (depth + 1)
        path[i][3] = zf * path[i][3] * (depth - i) / (depth + 1)


def _unwind(path, depth, k):
    of, zf = path[k][2], path[k][1]
    nxt = path[depth][3]
    for i in range(depth - 1, -1, -1):
        if of != 0:
            tmp = path[i][3]
            path[i][3] = nxt * (depth + 1) / ((i + 1) * of)
            nxt = tmp - path[i][3] * zf * (depth - i) / (depth + 1)
        else:
            path[i][3] = path[i][3] * (depth + 1) / (zf * (depth - i))
    for i in range(k, depth):
        path[i][:3] = path[i + 1][:3]
    path.pop()


def _unwound_sum(path, depth, k):
    of, zf = path[k][2], path[k][1]
    nxt, total = path[depth][3], 0.0
    for i in range(depth - 1, -1, -1):
        if of != 0:
            tmp = nxt * (depth + 1) / ((i + 1) * of)
            total += tmp
            nxt = path[i][3] - tmp * zf * (depth - i) / (depth + 1)
        else:
            total += path[i][3] / zf / ((depth - i) / (depth + 1))
    return total


def _recurse(t, x, phi, node, parent, depth, zf, of, fi):
    path = [p[:] for p in parent]
    _extend(path, depth, zf, of, fi)
    f = t["feat"][node]
    if f < 0:
        for i in range(1, depth + 1):
            w = _unwound_sum(path, depth, i)
            phi[path[i][0]] += w * (path[i][2] - path[i][1]) * t["value"][node]
        return
    hot, cold = ((t["left"][node], t["right"][node]) if x[f] < t["thr"][node]
                 else (t["right"][node], t["left"][node]))
    iz, io = 1.0, 1.0
    k = next((i for i in range(depth + 1) if path[i][0] == f), None)
    if k is not None:
        iz, io = path[k][1], path[k][2]
        _unwind(path, depth, k)
        depth -= 1
    c = t["cover"]
    _recurse(t, x, phi, hot, path, depth + 1, iz * c[hot] / c[node], io, f)
    _recurse(t, x, phi, cold, path, depth + 1, iz * c[cold] / c[node], 0.0, f)


def _avg_path(n: float) -> float:
    if n <= 1:
        return 0.0
    if n == 2:
        return 1.0
    return 2.0 * (math.log(n - 1.0) + 0.5772156649015329) - 2.0 * (n - 1.0) / n


class IsolationForestModel:
    """scikit-learn IsolationForest.score_samples, re-implemented."""

    def __init__(self, spec: dict):
        self.trees = [{k: np.asarray(v) for k, v in t.items()} for t in spec["trees"]]
        self.c = _avg_path(spec["max_samples"])

    def score_samples(self, X: np.ndarray) -> np.ndarray:
        X32 = np.atleast_2d(X).astype(np.float32)
        out = np.zeros(len(X32))
        for r, x in enumerate(X32):
            d = 0.0
            for t in self.trees:
                n, depth, xs = 0, 0, x[t["features"]]
                while t["left"][n] >= 0:
                    n = t["left"][n] if xs[t["feat"][n]] <= t["thr"][n] else t["right"][n]
                    depth += 1
                d += depth + _avg_path(t["n"][n])
            out[r] = -(2.0 ** (-d / (len(self.trees) * self.c)))
        return out


class LogisticModel:
    def __init__(self, spec: dict):
        self.mean, self.scale = np.asarray(spec["mean"]), np.asarray(spec["scale"])
        self.coef, self.b = np.asarray(spec["coef"]), float(spec["intercept"])

    def contributions(self, x: np.ndarray) -> np.ndarray:
        return self.coef * (np.asarray(x) - self.mean) / self.scale

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        z = (np.atleast_2d(X) - self.mean) / self.scale @ self.coef + self.b
        return 1.0 / (1.0 + np.exp(-z))


class Isotonic:
    def __init__(self, spec: dict):
        self.x, self.y = np.asarray(spec["x"]), np.asarray(spec["y"])

    def __call__(self, p):
        return np.interp(p, self.x, self.y)

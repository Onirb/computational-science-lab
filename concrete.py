"""Reproducible E01 benchmark: Random CV vs. Mix-Grouped CV on UCI Concrete data.

Source dataset (not redistributed in raw form):
  Prof. I-Cheng Yeh, "Modeling of strength of high performance concrete using
  artificial neural networks," Cement and Concrete Research 28(12), 1797-1808 (1998).
  UCI Machine Learning Repository #165 (CC BY 4.0).

Usage:
  python concrete.py runs/concrete/Concrete_Data.xls experiments/e/e01-data.js
"""

from __future__ import annotations

import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np

EXPECTED_SHA256 = "710076c66b9ca3f8050e7942f3dcbdbe04013534daeb0077ffd3079a52d8e0c4"
FEATURE_NAMES = [
    "cement_kg_m3",
    "slag_kg_m3",
    "fly_ash_kg_m3",
    "water_kg_m3",
    "superplasticizer_kg_m3",
    "coarse_agg_kg_m3",
    "fine_agg_kg_m3",
    "age_days",
    "strength_mpa",
]
MODEL_META = [
    ("mean", "Referência (média)"),
    ("ols", "Regressão linear (OLS)"),
    ("ols_log", "OLS + ln(1 + idade)"),
    ("tree", "Árvore de decisão (CART)"),
    ("rf", "Floresta aleatória (25 árvores)"),
]
AGE_BUCKETS = [
    ("d_1_7", "≤ 7 dias", lambda a: a <= 7),
    ("d_14_28", "14–28 dias", lambda a: 7 < a <= 28),
    ("d_56_90", "56–90 dias", lambda a: 28 < a <= 90),
    ("d_100p", "≥ 100 dias", lambda a: a > 90),
]
STRENGTH_BUCKETS = [
    ("low", "< 30 MPa", lambda s: s < 30),
    ("mid", "30–60 MPa", lambda s: 30 <= s < 60),
    ("high", "≥ 60 MPa", lambda s: s >= 60),
]
SEEDS = (42, 7, 13)


def parse_biff8_xls(path: Path) -> tuple[str, np.ndarray]:
    data = path.read_bytes()
    sha256 = hashlib.sha256(data).hexdigest()
    if sha256 != EXPECTED_SHA256:
        raise ValueError(
            f"SHA-256 divergente para {path}: esperado {EXPECTED_SHA256}, obtido {sha256}"
        )

    sec_size = 1 << struct.unpack_from("<H", data, 30)[0]
    dir_sec = struct.unpack_from("<i", data, 48)[0]
    difat = list(struct.unpack_from("<109i", data, 76))
    fat: list[int] = []
    for s in difat:
        if s < 0:
            break
        off = (s + 1) * sec_size
        fat.extend(struct.unpack_from(f"<{sec_size // 4}i", data, off))

    def read_chain(start: int) -> bytes:
        out = bytearray()
        s = start
        while s >= 0:
            out.extend(data[(s + 1) * sec_size : (s + 2) * sec_size])
            s = fat[s]
        return bytes(out)

    dir_bytes = read_chain(dir_sec)
    wb = None
    for i in range(0, len(dir_bytes), 128):
        entry = dir_bytes[i : i + 128]
        nlen = struct.unpack_from("<H", entry, 64)[0]
        name = entry[:nlen].decode("utf-16le", errors="ignore").rstrip("\x00")
        if name in ("Workbook", "Book"):
            start = struct.unpack_from("<i", entry, 116)[0]
            size = struct.unpack_from("<I", entry, 120)[0]
            wb = read_chain(start)[:size]
            break

    if wb is None:
        raise ValueError("Fluxo Workbook/Book não encontrado no arquivo .xls.")

    def rk_val(rk: int) -> float:
        if rk & 2:
            v = struct.unpack("<i", struct.pack("<I", rk & 0xFFFFFFFC))[0] >> 2
        else:
            v = struct.unpack("<d", struct.pack("<II", 0, rk & 0xFFFFFFFC))[0]
        return v / 100.0 if (rk & 1) else v

    rows: dict[int, dict[int, float]] = {}
    pos = 0
    while pos + 4 <= len(wb):
        rec, rlen = struct.unpack_from("<HH", wb, pos)
        body = wb[pos + 4 : pos + 4 + rlen]
        pos += 4 + rlen
        if rec == 0x0203:  # NUMBER
            r, c, _, v = struct.unpack_from("<HHHd", body, 0)
            rows.setdefault(r, {})[c] = v
        elif rec == 0x027E:  # RK
            r, c, _, rk = struct.unpack_from("<HHHI", body, 0)
            rows.setdefault(r, {})[c] = rk_val(rk)
        elif rec == 0x00BD:  # MULRK
            r, c0 = struct.unpack_from("<HH", body, 0)
            c_last = struct.unpack_from("<H", body, rlen - 2)[0]
            for k in range(c_last - c0 + 1):
                _, rk = struct.unpack_from("<HI", body, 4 + k * 6)
                rows.setdefault(r, {})[c0 + k] = rk_val(rk)

    valid = [
        [rows[r][c] for c in range(9)]
        for r in sorted(rows)
        if len(rows[r]) == 9
    ]
    if len(valid) != 1030:
        raise ValueError(f"Esperado 1.030 registros numéricos, obtido {len(valid)}.")
    return sha256, np.array(valid, dtype=float)


def fit_ols(x_tr: np.ndarray, y_tr: np.ndarray) -> np.ndarray:
    a = np.column_stack([np.ones(len(x_tr)), x_tr])
    w, *_ = np.linalg.lstsq(a, y_tr, rcond=None)
    return w


def pred_ols(w: np.ndarray, x_te: np.ndarray) -> np.ndarray:
    return np.column_stack([np.ones(len(x_te)), x_te]) @ w


def fit_tree(
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    max_depth: int = 8,
    min_leaf: int = 4,
    rng: np.random.Generator | None = None,
    n_feat: int | None = None,
):
    def build(idx: np.ndarray, depth: int):
        yv = y_tr[idx]
        mean = float(yv.mean())
        if depth >= max_depth or len(idx) < 2 * min_leaf or yv.std() < 1e-9:
            return ("leaf", mean)
        feats = (
            range(x_tr.shape[1])
            if n_feat is None
            else rng.choice(x_tr.shape[1], n_feat, replace=False)
        )
        best_score = -1.0
        best = None
        tot_sum = yv.sum()
        n = len(idx)
        base_ss = (tot_sum * tot_sum) / n
        for f in feats:
            vals = x_tr[idx, f]
            order = np.argsort(vals)
            sv = vals[order]
            sy = yv[order]
            csum = np.cumsum(sy)
            valid_pos = np.where(sv[:-1] != sv[1:])[0]
            valid_pos = valid_pos[
                (valid_pos + 1 >= min_leaf) & (n - (valid_pos + 1) >= min_leaf)
            ]
            if len(valid_pos) == 0:
                continue
            ls = csum[valid_pos]
            ln = valid_pos + 1
            rs = tot_sum - ls
            rn = n - ln
            gain = (ls * ls) / ln + (rs * rs) / rn - base_ss
            k = int(np.argmax(gain))
            if gain[k] > best_score:
                best_score = float(gain[k])
                pos = int(valid_pos[k])
                thr = 0.5 * (sv[pos] + sv[pos + 1])
                best = (f, thr, idx[order[: pos + 1]], idx[order[pos + 1 :]])
        if best is None or best_score <= 1e-9:
            return ("leaf", mean)
        f, thr, lidx, ridx = best
        return ("node", f, thr, build(lidx, depth + 1), build(ridx, depth + 1))

    return build(np.arange(len(y_tr)), 0)


def pred_tree(node, x_te: np.ndarray) -> np.ndarray:
    out = np.empty(len(x_te), dtype=float)

    def walk(nd, idx: np.ndarray):
        if nd[0] == "leaf":
            out[idx] = nd[1]
            return
        _, f, thr, left, right = nd
        m = x_te[idx, f] <= thr
        if m.any():
            walk(left, idx[m])
        if (~m).any():
            walk(right, idx[~m])

    walk(node, np.arange(len(x_te)))
    return out


def fit_rf(x_tr: np.ndarray, y_tr: np.ndarray, n_trees: int = 25, seed: int = 0):
    rng = np.random.default_rng(seed)
    n = len(y_tr)
    trees = []
    for _ in range(n_trees):
        bidx = rng.integers(0, n, size=n)
        trees.append(
            fit_tree(x_tr[bidx], y_tr[bidx], max_depth=10, min_leaf=3, rng=rng, n_feat=5)
        )
    return trees


def pred_rf(trees, x_te: np.ndarray) -> np.ndarray:
    return np.mean([pred_tree(t, x_te) for t in trees], axis=0)


def metrics_for(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    err = y_pred - y_true
    rmse = float(np.sqrt(np.mean(err ** 2)))
    mae = float(np.mean(np.abs(err)))
    ss_tot = float(np.sum((y_true - y_true.mean()) ** 2))
    r2 = float(1.0 - np.sum(err ** 2) / ss_tot) if ss_tot > 0 else 0.0
    return {
        "n": int(len(y_true)),
        "rmse": round(rmse, 4),
        "mae": round(mae, 4),
        "r2": round(r2, 4),
        "bias": round(float(np.mean(err)), 4),
    }


def run_benchmark(arr: np.ndarray, sha256: str) -> dict:
    x = arr[:, :8]
    x_log = x.copy()
    x_log[:, 7] = np.log1p(x_log[:, 7])
    y = arr[:, 8]

    keys = [tuple(round(v, 3) for v in row[:7]) for row in arr]
    uniq_keys = list(dict.fromkeys(keys))
    key_to_gid = {k: i for i, k in enumerate(uniq_keys)}
    groups = np.array([key_to_gid[k] for k in keys], dtype=int)

    counts_per_mix = np.bincount(groups)
    shared_rows = int(np.sum(counts_per_mix[groups] > 1))
    exact_dup_mix_age = int(
        len(arr) - len({tuple(round(v, 3) for v in row[:8]) for row in arr})
    )

    stats_by_feature = {
        name: {
            "min": round(float(arr[:, i].min()), 3),
            "mean": round(float(arr[:, i].mean()), 3),
            "max": round(float(arr[:, i].max()), 3),
        }
        for i, name in enumerate(FEATURE_NAMES)
    }

    split_results: dict[str, dict] = {}
    oof_store: dict[str, dict[str, np.ndarray]] = {
        "random": {m: np.zeros(len(y)) for m, _ in MODEL_META},
        "group": {m: np.zeros(len(y)) for m, _ in MODEL_META},
    }
    max_group_overlap_group_cv = 0
    avg_group_overlap_random_cv = []

    for mode in ("random", "group"):
        per_seed_metrics: dict[str, list[dict[str, float]]] = {m: [] for m, _ in MODEL_META}
        per_seed_hi: dict[str, list[float]] = {m: [] for m, _ in MODEL_META}

        for seed in SEEDS:
            rng = np.random.default_rng(seed)
            if mode == "random":
                perm = rng.permutation(len(y))
                folds = np.array_split(perm, 5)
            else:
                ug = rng.permutation(len(uniq_keys))
                gfolds = np.array_split(ug, 5)
                folds = [np.where(np.isin(groups, gf))[0] for gf in gfolds]

            preds = {m: np.zeros(len(y)) for m, _ in MODEL_META}
            for fi in range(5):
                te = folds[fi]
                tr = np.concatenate([folds[j] for j in range(5) if j != fi])
                tr_g = set(groups[tr].tolist())
                te_g = set(groups[te].tolist())
                ov = len(tr_g & te_g)
                if mode == "group":
                    max_group_overlap_group_cv = max(max_group_overlap_group_cv, ov)
                else:
                    avg_group_overlap_random_cv.append(ov / max(1, len(te_g)))

                preds["mean"][te] = y[tr].mean()
                preds["ols"][te] = pred_ols(fit_ols(x[tr], y[tr]), x[te])
                preds["ols_log"][te] = pred_ols(fit_ols(x_log[tr], y[tr]), x_log[te])
                preds["tree"][te] = pred_tree(
                    fit_tree(x[tr], y[tr], max_depth=8, min_leaf=4), x[te]
                )
                preds["rf"][te] = pred_rf(
                    fit_rf(x[tr], y[tr], n_trees=25, seed=seed * 10 + fi), x[te]
                )

            hi_mask = y >= 60
            for m, _ in MODEL_META:
                per_seed_metrics[m].append(metrics_for(y, preds[m]))
                per_seed_hi[m].append(
                    float(np.sqrt(np.mean((preds[m][hi_mask] - y[hi_mask]) ** 2)))
                )
                if seed == SEEDS[0]:
                    oof_store[mode][m] = preds[m]

        mode_out = {}
        for m, _ in MODEL_META:
            ms = per_seed_metrics[m]
            rmses = [d["rmse"] for d in ms]
            maes = [d["mae"] for d in ms]
            r2s = [d["r2"] for d in ms]
            mode_out[m] = {
                "rmse": round(float(np.mean(rmses)), 4),
                "rmseStd": round(float(np.std(rmses)), 4),
                "mae": round(float(np.mean(maes)), 4),
                "r2": round(float(np.mean(r2s)), 4),
                "rmseHigh": round(float(np.mean(per_seed_hi[m])), 4),
            }
        split_results[mode] = mode_out

    # Select 12 diverse multi-age mixes (>= 4 distinct ages, sorted by strength span)
    mix_to_indices: dict[int, list[int]] = {}
    for idx, gid in enumerate(groups.tolist()):
        mix_to_indices.setdefault(gid, []).append(idx)

    candidates = []
    for gid, idxs in mix_to_indices.items():
        ages = sorted({float(arr[i, 7]) for i in idxs})
        if len(ages) >= 4:
            max_str = max(float(arr[i, 8]) for i in idxs)
            candidates.append((len(ages), max_str, gid, idxs))
    candidates.sort(key=lambda t: (t[0], t[1]), reverse=True)

    # Spread across low, mid, and high strength mixes
    chosen_gids = []
    pools = [
        [c for c in candidates if c[1] < 45],
        [c for c in candidates if 45 <= c[1] < 65],
        [c for c in candidates if c[1] >= 65],
    ]
    for pool in pools:
        for c in pool[:4]:
            chosen_gids.append(c[2])
    if len(chosen_gids) < 12:
        for c in candidates:
            if c[2] not in chosen_gids:
                chosen_gids.append(c[2])
            if len(chosen_gids) >= 12:
                break

    trajectories = []
    for gid in chosen_gids:
        idxs = sorted(mix_to_indices[gid], key=lambda i: (arr[i, 7], arr[i, 8]))
        row0 = arr[idxs[0]]
        binder = float(row0[0] + row0[1] + row0[2])
        wc_ratio = float(row0[3] / binder) if binder > 0 else 0.0
        pts = []
        for i in idxs:
            pts.append(
                {
                    "age": int(round(arr[i, 7])),
                    "obs": round(float(arr[i, 8]), 2),
                    "rfRand": round(float(oof_store["random"]["rf"][i]), 2),
                    "rfGroup": round(float(oof_store["group"]["rf"][i]), 2),
                    "treeRand": round(float(oof_store["random"]["tree"][i]), 2),
                    "treeGroup": round(float(oof_store["group"]["tree"][i]), 2),
                    "olsLogRand": round(float(oof_store["random"]["ols_log"][i]), 2),
                    "olsLogGroup": round(float(oof_store["group"]["ols_log"][i]), 2),
                }
            )
        trajectories.append(
            {
                "mixId": int(gid),
                "label": f"Traço #{gid} · cimento {row0[0]:.0f} · a/agl {wc_ratio:.2f}",
                "cement": round(float(row0[0]), 1),
                "slag": round(float(row0[1]), 1),
                "flyAsh": round(float(row0[2]), 1),
                "water": round(float(row0[3]), 1),
                "superplasticizer": round(float(row0[4]), 1),
                "coarseAgg": round(float(row0[5]), 1),
                "fineAgg": round(float(row0[6]), 1),
                "waterBinderRatio": round(wc_ratio, 3),
                "points": pts,
            }
        )

    # Compact out-of-fold table (seed=42) for live client-side filtering
    # Columns: [obs, age, mixId, r_mean, r_ols, r_ols_log, r_tree, r_rf, g_mean, g_ols, g_ols_log, g_tree, g_rf]
    rows_compact = []
    for i in range(len(y)):
        rows_compact.append(
            [
                round(float(y[i]), 2),
                int(round(arr[i, 7])),
                int(groups[i]),
                round(float(oof_store["random"]["mean"][i]), 2),
                round(float(oof_store["random"]["ols"][i]), 2),
                round(float(oof_store["random"]["ols_log"][i]), 2),
                round(float(oof_store["random"]["tree"][i]), 2),
                round(float(oof_store["random"]["rf"][i]), 2),
                round(float(oof_store["group"]["mean"][i]), 2),
                round(float(oof_store["group"]["ols"][i]), 2),
                round(float(oof_store["group"]["ols_log"][i]), 2),
                round(float(oof_store["group"]["tree"][i]), 2),
                round(float(oof_store["group"]["rf"][i]), 2),
            ]
        )

    return {
        "attribution": {
            "owner": "Prof. I-Cheng Yeh (1998), Cement and Concrete Research 28(12), 1797-1808",
            "repository": "UCI Machine Learning Repository #165 (CC BY 4.0)",
            "sourceSha256": sha256,
        },
        "dataset": {
            "rows": int(len(arr)),
            "distinctMixes": int(len(uniq_keys)),
            "sharedMixRows": shared_rows,
            "sharedMixPct": round((shared_rows / len(arr)) * 100, 1),
            "duplicateMixAgePairs": exact_dup_mix_age,
            "seeds": list(SEEDS),
            "folds": 5,
            "maxGroupOverlapGroupCV": int(max_group_overlap_group_cv),
            "meanGroupOverlapRandomCVPct": round(
                float(np.mean(avg_group_overlap_random_cv)) * 100, 1
            ),
            "features": stats_by_feature,
        },
        "models": [{"id": m, "label": label} for m, label in MODEL_META],
        "cvResults": split_results,
        "trajectories": trajectories,
        "oofSeed42": rows_compact,
    }


def main() -> int:
    if len(sys.argv) != 3:
        print("Uso: python concrete.py <Concrete_Data.xls> <e01-data.js>", file=sys.stderr)
        return 2
    in_path = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    sha256, arr = parse_biff8_xls(in_path)
    payload = run_benchmark(arr, sha256)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    js_body = (
        "// Generated by concrete.py from UCI Concrete Compressive Strength (I-Cheng Yeh, 1998, CC BY 4.0)\n"
        "(function (root) {\n"
        "  'use strict';\n"
        f"  const E01_DATA = {json.dumps(payload, separators=(',', ':'), ensure_ascii=False)};\n"
        "  if (typeof module !== 'undefined' && module.exports) {\n"
        "    module.exports = E01_DATA;\n"
        "  } else {\n"
        "    root.E01_DATA = E01_DATA;\n"
        "  }\n"
        "})(typeof globalThis !== 'undefined' ? globalThis : window);\n"
    )
    out_path.write_text(js_body, encoding="utf-8")
    print(
        f"OK: {out_path} ({len(js_body)} bytes) | rows={payload['dataset']['rows']} "
        f"| mixes={payload['dataset']['distinctMixes']} "
        f"| maxGroupOverlap={payload['dataset']['maxGroupOverlapGroupCV']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

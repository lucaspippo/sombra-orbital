"""Variantes exploratorias, declaradas ANTES de mirar resultados, evaluadas con la misma ventana creciente.

No se usan en la app: sirven para comprobar si alguna alternativa simple supera de verdad al modelo base.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import model as m  # noqa: E402


def run() -> dict[str, dict]:
    rows = m.load_rows()
    known = [r for r in rows if r[2] is not None]
    start = next(i for i, r in enumerate(known) if r[0] == "2018Q4")
    sign = lambda v: v >= 0  # noqa: E731

    def score(predict) -> dict:
        preds, reals = [], []
        for i in range(start, len(known)):
            preds.append(predict(i))
            reals.append(known[i][2])
        hits = sum(sign(p) == sign(y) for p, y in zip(preds, reals))
        mae = sum(abs(p - y) for p, y in zip(preds, reals)) / len(reals)
        return {"aciertos": hits, "total": len(reals), "mae": round(mae, 4)}

    def base(i):
        f = m.ols([(x, y) for _, x, y in known[:i]])
        return f.a + f.b * known[i][1]

    def intercept_only(i):
        ys = [y for _, _, y in known[:i]]
        return sum(ys) / len(ys)

    def rolling20(i):
        f = m.ols([(x, y) for _, x, y in known[max(0, i - 20) : i]])
        return f.a + f.b * known[i][1]

    def two_quarter(i):  # Δ promedio de los últimos 2 trimestres como regresor
        xs = [(known[j][1] + known[j - 1][1]) / 2 for j in range(max(1, 0), i + 1)]
        pts = [(xs[j - 1], known[j][2]) for j in range(1, i)]
        f = m.ols(pts)
        return f.a + f.b * xs[i - 1]

    def momentum(i):  # retorno del trimestre anterior (sin refinación) como control
        pts = [(known[j - 1][2], known[j][2]) for j in range(1, i)]
        f = m.ols(pts)
        return f.a + f.b * known[i - 1][2]

    return {
        "base (a + b*Δref)": score(base),
        "solo media histórica": score(intercept_only),
        "base con ventana móvil 20q": score(rolling20),
        "Δref promedio 2 trimestres": score(two_quarter),
        "solo momentum de precio (control)": score(momentum),
    }


if __name__ == "__main__":
    for k, v in run().items():
        print(f"{k:38s} dirección {v['aciertos']}/{v['total']}  MAE {v['mae']}")

"""Backtest reproducible del modelo de "próxima lectura".

Uso:
    python3 eval/backtest.py            # imprime el informe y escribe eval/results.json
    python3 eval/backtest.py --check    # falla si data/modelo.json (lo que muestra la app) difiere
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import model as m  # noqa: E402


def evaluate() -> dict:
    rows = m.load_rows()
    known = [r for r in rows if r[2] is not None]
    fit = m.ols([(x, y) for _, x, y in known])
    bt = m.walk_forward(rows)
    n, hits = len(bt), sum(r["ok"] for r in bt)
    always_up = sum(r["real"] >= 0 for r in bt)
    base_rate = always_up / n
    preds = [r["pred"] for r in bt]
    reals = [r["real"] for r in bt]
    # Referencias: pronóstico cero y media histórica expansiva (sin mirar el futuro)
    mae_model = sum(abs(p - y) for p, y in zip(preds, reals)) / n
    mae_zero = sum(abs(y) for y in reals) / n
    ss_model = sum((y - p) ** 2 for p, y in zip(preds, reals))
    start = len(known) - n  # índice del primer trimestre evaluado dentro de `known`
    ss_mean = sum((r["real"] - sum(y for _, _, y in known[: start + i]) / (start + i)) ** 2 for i, r in enumerate(bt))
    lo, hi = m.bootstrap_hit_ci([r["ok"] for r in bt])
    return {
        "modelo": "ret(q+1) = a + b * delta_refinacion(q)",
        "n_trimestres_ajuste": len(known),
        "a": round(fit.a, 4),
        "b": round(fit.b, 4),
        "corr_en_muestra": round(m.pearson([x for _, x, _ in known], [y for _, _, y in known]), 3),
        "backtest": {
            "primer_trimestre": bt[0]["q"],
            "total": n,
            "aciertos_direccion": hits,
            "tasa_acierto": round(hits / n, 3),
            "ic95_tasa_acierto_bootstrap": [round(lo, 3), round(hi, 3)],
            "base_siempre_sube": always_up,
            "tasa_base": round(base_rate, 3),
            "p_valor_vs_azar_50": round(m.binom_p_ge(hits, n, 0.5), 3),
            "p_valor_vs_tasa_base": round(m.binom_p_ge(hits, n, base_rate), 3),
            "corr_fuera_de_muestra": round(m.pearson(preds, reals), 3),
            "mae_modelo": round(mae_model, 4),
            "mae_pronostico_cero": round(mae_zero, 4),
            "r2_fuera_de_muestra_vs_media_historica": round(1 - ss_model / ss_mean, 3),
        },
        "detalle": [{**r, "pred": round(r["pred"], 4), "real": round(r["real"], 4)} for r in bt],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="comparar con data/modelo.json")
    args = ap.parse_args()
    res = evaluate()
    b = res["backtest"]
    print(f"Ajuste completo: a={res['a']:+.4f} b={res['b']:.4f} corr={res['corr_en_muestra']} n={res['n_trimestres_ajuste']}")
    print(f"Backtest {b['primer_trimestre']}..: dirección {b['aciertos_direccion']}/{b['total']} ({b['tasa_acierto']:.0%}), IC95% bootstrap {b['ic95_tasa_acierto_bootstrap']}")
    print(f"'Siempre sube': {b['base_siempre_sube']}/{b['total']} ({b['tasa_base']:.0%})  p vs azar={b['p_valor_vs_azar_50']}  p vs tasa base={b['p_valor_vs_tasa_base']}")
    print(f"Corr. fuera de muestra={b['corr_fuera_de_muestra']}  MAE modelo={b['mae_modelo']}  MAE cero={b['mae_pronostico_cero']}  R2 OOS vs media={b['r2_fuera_de_muestra_vs_media_historica']}")
    if args.check:
        shipped = json.loads((m.DATA / "modelo.json").read_text())
        ok = (
            abs(shipped["a"] - res["a"]) < 5e-4
            and abs(shipped["b"] - res["b"]) < 5e-4
            and shipped["backtest"]["aciertos"] == b["aciertos_direccion"]
            and shipped["backtest"]["total"] == b["total"]
            and shipped["backtest"]["base_siempre_sube"] == b["base_siempre_sube"]
        )
        print("OK: coincide con data/modelo.json" if ok else "ERROR: no coincide con data/modelo.json")
        return 0 if ok else 1
    (Path(__file__).resolve().parent / "results.json").write_text(json.dumps(res, ensure_ascii=False, indent=1) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Modelo de "próxima lectura" y backtest walk-forward. Solo biblioteca estándar.

Modelo: retorno de YPF en el trimestre q+1 = a + b * Δ refinación del trimestre q
(Δ = variación trimestral del crudo procesado en La Plata, Secretaría de Energía).
"""
from __future__ import annotations

import calendar
import json
import math
import random
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


def quarter_of(month: str) -> str:
    """'2016-05' -> '2016Q2'."""
    year, mon = month.split("-")
    return f"{year}Q{(int(mon) - 1) // 3 + 1}"


def quarter_end(q: str) -> str:
    year, qq = int(q[:4]), int(q[-1])
    mon = qq * 3
    return f"{year}-{mon:02d}-{calendar.monthrange(year, mon)[1]}"


def refining_deltas(monthly: list[dict]) -> dict[str, float]:
    """Variación trimestral del crudo procesado; solo trimestres completos (3 meses)."""
    total: dict[str, float] = defaultdict(float)
    months: dict[str, int] = defaultdict(int)
    for row in monthly:
        q = quarter_of(row["mes"])
        total[q] += row["m3"]
        months[q] += 1
    qs = sorted(q for q in total if months[q] == 3)
    return {qs[i]: total[qs[i]] / total[qs[i - 1]] - 1 for i in range(1, len(qs))}


def price_at(candles: list[dict], date: str) -> float | None:
    """Último cierre semanal con fecha <= `date`."""
    last = None
    for c in candles:
        if c["time"] <= date:
            last = c["close"]
        else:
            break
    return last


def next_quarter_returns(deltas: dict[str, float], candles: list[dict]) -> list[tuple[str, float, float | None]]:
    """[(q, Δrefinación_q, retorno de YPF en q+1 | None si aún no se conoce)]."""
    qs = sorted(deltas)
    rows = []
    for i, q in enumerate(qs):
        ret = None
        if i + 1 < len(qs) and qs[i + 1] == _next_q(q):
            p0, p1 = price_at(candles, quarter_end(q)), price_at(candles, quarter_end(qs[i + 1]))
            if p0 and p1 and candles[0]["time"] <= quarter_end(q):
                ret = p1 / p0 - 1
        rows.append((q, deltas[q], ret))
    return rows


def _next_q(q: str) -> str:
    y, n = int(q[:4]), int(q[-1])
    return f"{y + (n == 4)}Q{n % 4 + 1}"


@dataclass(frozen=True)
class Fit:
    a: float
    b: float


def ols(points: list[tuple[float, float]]) -> Fit:
    n = len(points)
    mx = sum(x for x, _ in points) / n
    my = sum(y for _, y in points) / n
    sxx = sum((x - mx) ** 2 for x, _ in points)
    b = sum((x - mx) * (y - my) for x, y in points) / sxx if sxx else 0.0
    return Fit(my - b * mx, b)


def pearson(xs: list[float], ys: list[float]) -> float:
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx, syy = sum((x - mx) ** 2 for x in xs), sum((y - my) ** 2 for y in ys)
    return sxy / math.sqrt(sxx * syy)


def walk_forward(rows: list[tuple[str, float, float | None]], first: str = "2018Q4") -> list[dict]:
    """Ventana creciente: para cada trimestre se ajusta SOLO con trimestres anteriores."""
    known = [r for r in rows if r[2] is not None]
    start = next(i for i, r in enumerate(known) if r[0] == first)
    out = []
    for i in range(start, len(known)):
        fit = ols([(x, y) for _, x, y in known[:i]])
        q, x, y = known[i]
        out.append({"q": q, "pred": fit.a + fit.b * x, "real": y, "ok": (fit.a + fit.b * x >= 0) == (y >= 0)})
    return out


def binom_p_ge(k: int, n: int, p: float) -> float:
    """P(X >= k) para X ~ Binomial(n, p)."""
    return sum(math.comb(n, i) * p**i * (1 - p) ** (n - i) for i in range(k, n + 1))


def bootstrap_hit_ci(oks: list[bool], iters: int = 5000, seed: int = 7) -> tuple[float, float]:
    rng = random.Random(seed)
    n = len(oks)
    rates = sorted(sum(rng.choice(oks) for _ in range(n)) / n for _ in range(iters))
    return rates[int(0.025 * iters)], rates[int(0.975 * iters)]


def load_rows() -> list[tuple[str, float, float | None]]:
    ext = json.loads((DATA / "externos.json").read_text())
    ypf = json.loads((DATA / "ypf_semanal.json").read_text())
    return next_quarter_returns(refining_deltas(ext["refino_laplata_m3"]), ypf["velas"])

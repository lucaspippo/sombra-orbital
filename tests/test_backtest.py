import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "eval"))
import backtest  # noqa: E402
import model as m  # noqa: E402


class ModelTests(unittest.TestCase):
    def test_quarter_helpers(self):
        self.assertEqual(m.quarter_of("2016-05"), "2016Q2")
        self.assertEqual(m.quarter_end("2024Q1"), "2024-03-31")
        self.assertEqual(m._next_q("2024Q4"), "2025Q1")

    def test_ols_recovers_line(self):
        fit = m.ols([(0, 1), (1, 3), (2, 5)])
        self.assertAlmostEqual(fit.a, 1)
        self.assertAlmostEqual(fit.b, 2)

    def test_binomial_tail(self):
        self.assertAlmostEqual(m.binom_p_ge(0, 10, 0.5), 1.0)
        self.assertAlmostEqual(m.binom_p_ge(10, 10, 0.5), 0.5**10)

    def test_walk_forward_has_no_lookahead(self):
        """Cada predicción debe poder reproducirse ajustando solo con trimestres anteriores."""
        rows = m.load_rows()
        known = [r for r in rows if r[2] is not None]
        for r in m.walk_forward(rows)[:5]:
            i = next(k for k, kr in enumerate(known) if kr[0] == r["q"])
            fit = m.ols([(x, y) for _, x, y in known[:i]])
            self.assertAlmostEqual(r["pred"], fit.a + fit.b * known[i][1])


class ReproducibilityTests(unittest.TestCase):
    def test_matches_shipped_model(self):
        res = backtest.evaluate()
        self.assertEqual(res["backtest"]["total"], 31)
        self.assertEqual(res["backtest"]["aciertos_direccion"], 18)
        self.assertEqual(res["backtest"]["base_siempre_sube"], 20)


if __name__ == "__main__":
    unittest.main()

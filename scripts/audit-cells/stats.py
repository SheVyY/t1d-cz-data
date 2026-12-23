"""Interval formulas written from their published definitions, not from the pipeline."""
import math

from scipy.stats import gamma

Z = 1.959963984540054


def wilson(k, n):
    p = k / n
    d = 1 + Z * Z / n
    mid = (p + Z * Z / 2 / n) / d
    half = Z * math.sqrt(p * (1 - p) / n + Z * Z / 4 / n / n) / d
    return 100 * max(0, mid - half), 100 * min(1, mid + half)


def byar(events, base, scale=1e5):
    """Rate with Byar's 95 % interval; zero events use the exact one-sided Poisson bound."""
    if events == 0:
        return 0, 0, 3.6888794541139363 / base * scale
    low = events * max(0, 1 - 1 / (9 * events) - Z / 3 / math.sqrt(events)) ** 3
    n = events + 1
    high = n * (1 - 1 / (9 * n) + Z / 3 / math.sqrt(n)) ** 3
    return events / base * scale, low / base * scale, high / base * scale


def fay_feuer(weights, counts):
    """Age-standardised rate with the exact gamma interval of Fay and Feuer (1997)."""
    rate = sum(w * c for w, c in zip(weights, counts))
    var = sum(w * w * c for w, c in zip(weights, counts))
    top = max(weights)
    low = gamma.ppf(0.025, rate * rate / var, scale=var / rate)
    high = gamma.ppf(0.975, (rate + top) ** 2 / (var + top * top), scale=(var + top * top) / (rate + top))
    return rate, low, high

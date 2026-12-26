"""Verify browser results independently with Python's standard library.

Usage: python research/verify.py [flip-comparison-torus-2026.json]
Input can be one experiment or a list of experiments.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path


def features(j: int, i: int, n: int, wrap: bool):
    def displacement(delta):
        if wrap:
            delta = (delta + n // 2) % n - n // 2
        return max(-2, min(2, delta)) / 2

    return displacement(i % n - j % n), displacement(i // n - j // n)


def infer(weights, x, y):
    total = weights[-1]
    for k in range(0, 64, 4):
        a, b, bias, out = weights[k : k + 4]
        total += out * math.tanh(a * x + b * y + bias)
    return 1 / (1 + math.exp(-total))


def is_neighbor(rule, j, i, n):
    x = abs(i % n - j % n)
    y = abs(i // n - j // n)
    if rule == "torus":
        x, y = min(x, n - x), min(y, n - y)
    return max(x, y) <= 1 if rule == "moore" else x + y <= 1


def columns(n, rule, predictor):
    ids = range(n * n)
    real = [sum(1 << i for i in ids if is_neighbor(rule, j, i, n)) for j in ids]
    learned = [sum(1 << i for i in ids if predictor(j, i, n) >= 0.5) for j in ids]
    return real, learned


def build_plan(columns):
    """Eliminate binary columns as integers, tracking which presses produced each.

    This is independent of the JS row-based implementation. Pivots may differ
    but both use the same leftmost independent subset of press columns.
    """
    basis = {}

    def reduce(v, x=0):
        while v:
            pivot = v.bit_length() - 1
            if pivot not in basis:
                break
            mask, moves = basis[pivot]
            v ^= mask
            x ^= moves
        return v, x

    for j, column in enumerate(columns):
        residual, moves = reduce(column, 1 << j)
        if residual:
            basis[residual.bit_length() - 1] = residual, moves
    return reduce


def simulate(columns, moves):
    board = 0
    for j, column in enumerate(columns):
        if moves >> j & 1:
            board ^= column
    return board


def rollout(real, learned, count, seed):
    plan = build_plan(learned)
    hits = 0
    for k in range(count):
        goal = 0
        for col in real:
            seed = (1664525 * seed + 1013904223) & 0xFFFFFFFF
            if seed / 2**32 < 0.38:
                goal ^= col
        if not goal:
            goal = real[k % len(real)]
        remainder, moves = plan(goal)
        hits += int(not remainder and simulate(real, moves) == goal)
    return hits


def verify(record):
    rule = record["rule"]
    opts = record["options"]
    weights = record["weights"]
    if (
        record["format"] != "flip-lab-rule-1"
        or len(weights) != 65
        or rule not in ("cross", "moore", "torus")
        or not all(math.isfinite(x) for x in weights)
    ):
        raise ValueError("Unrecognized model")

    def predict(j, i, n):
        return infer(weights, *features(j, i, n, opts.get("wrap", False)))

    loss = 0
    correct = total = 0
    for n, presses in [(3, range(9)), (5, [12] if opts.get("extra") else [])]:
        for j in presses:
            for i in range(n * n):
                y = is_neighbor(rule, j, i, n)
                p = predict(j, i, n)
                correct += int((p >= 0.5) == y)
                loss -= math.log(max(1e-15, p if y else 1 - p))
                total += 1
    metric = record["metric"]
    if abs(loss / total - metric["loss"]) > 1e-9 or (correct, total) != (
        metric["hits"],
        metric["count"],
    ):
        raise AssertionError("Training metrics differ")
    if [test["n"] for test in record["tests"]] != [3, 5, 9]:
        raise AssertionError("Evaluation sizes differ")
    for test in record["tests"]:
        n = test["n"]
        real, learned = columns(n, rule, predict)
        hits = sum(a == b for a, b in zip(real, learned))
        if hits != test["correct"] or len(real) != test["total"]:
            raise AssertionError(f"{n}x{n} single-press response differs")
        r = test["rollout"]
        if (r["examples"], r["seed"]) != (64, 1701) or rollout(real, learned, 64, 1701) != r["hits"]:
            raise AssertionError(f"{n}x{n} planning result differs")
    return metric["loss"]


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("example.json")
    data = json.loads(path.read_text(encoding="utf-8"))
    models = data if isinstance(data, list) else [data]
    if not models:
        raise ValueError("No experiments")
    for model in models:
        verify(model)
    print(
        f"PASS: {len(models)} models, {len(models) * 3 * 64} plans, weights, losses and all response masks."
    )

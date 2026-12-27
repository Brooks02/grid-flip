# FLIP LAB

Press a tile and it flips along with its orthogonal neighbors. **Can you turn a white 3×3 board black in five moves?**

[Play](https://brooks02.github.io/grid-flip/) · [48-second gameplay video](https://brooks02.github.io/grid-flip/docs/preview.mp4) · [中文](README.md)

[![A handheld puzzle game at a pixel-art observatory](docs/view/play.jpg)](https://brooks02.github.io/grid-flip/)

The interface is in Simplified Chinese. The game runs entirely in your browser. Download the repository and open `index.html` to play offline, or run `node tools/bundle.js` to get a single portable HTML file.

Try the [seven-press challenge](https://brooks02.github.io/grid-flip/#p=AQQAAgAAJYE). The target has only five dark cells, yet it is one of just 32 farthest targets reachable from a blank 4×4 board.

Turn your phone sideways to put the board on the left and the controls on the right. On 7×7 and larger boards, touch and hold to magnify a cell. Slide to adjust, then release to flip. Slide off the board before releasing to cancel. A dashed outline marks a neighbor across a wrapped edge.

## Try a guided route

1. Start on the [handheld](https://brooks02.github.io/grid-flip/). Click tiles or press 1–9. Try Z to undo, Y to redo, H for a hint, and R to restart. The play button shows or demonstrates a solution without changing your position.
2. Open the [cube](https://brooks02.github.io/grid-flip/#cube). Rotate it by dragging and press a corner. The affected tiles span three faces. The unfolded view is fully playable.
3. In the [studio](https://brooks02.github.io/grid-flip/#make), draw a goal or wire up a directed graph. Export a PNG and drop the original image back onto the game to recover the puzzle. Scan the QR code to open the same challenge online. Codes are generated locally with the bundled [qrcode-generator](js/vendor/qrcode.js) library.
4. Visit the [atlas](https://brooks02.github.io/grid-flip/#atlas-4). Each star is a board. The classic binary 3×3 board has one connected component. The 4×4 board has 16 components of 4,096 positions each. After a win, compare your trace to a shortest path.
5. In the [lab](https://brooks02.github.io/grid-flip/#proof), observe how each press flips exactly two of the eight outlined cells. Their parity never changes. The [dimension explorer](https://brooks02.github.io/grid-flip/#sizes) computes reachability for open binary cross boards up to 10,000 rows and 10,000 columns.

[![Playing directly on the six faces or on the unfolded net](docs/view/cube.jpg)](https://brooks02.github.io/grid-flip/#cube)

## What the model learns

The [training experiment](https://brooks02.github.io/grid-flip/#learn) fits a small neural network to the response of a board to a single press. It uses a shared 2–16–1 network, ordinary or wrapped relative offsets, and optionally one extra 5×5 center press. The network predicts which cells flip. A separate finite-field solver plans with that prediction. Each plan is tested under the real rule.

For the default toroidal task and seed 2026, all nine 3×3 responses are correct after training. The baseline gets 0 of 81 full responses right on 9×9, while the model with both changes gets 81 of 81. These are controlled examples under a strong spatial assumption. They do not establish general reasoning ability.

## Run the checks

```sh
node tests/solver.test.js
node tests/torus-exhaustive.js
node research/run.js --all experiments.json
python research/verify.py experiments.json
```

The second command is an optional exhaustive check of one 12×12 ternary torus. The Python verifier uses only the standard library. The optional end-to-end suite uses Python Playwright.

Run `python tests/browser_test.py --web` or add `--engine firefox` or `--engine webkit` with the corresponding Playwright browser installed. Some media backends cannot play audio embedded in a single HTML file. If that happens, the scene menu offers to save the MP3. The hosted game and the unbundled source use a separate audio file.

The hosted game caches its code before the scene art and music. Check the help menu for offline readiness or retry a missing download. Run `python tests/offline_test.py` to simulate slow or missing media, play offline, and verify that retry downloads only the missing files.

The 60 playable square configurations span sizes 3–12, cross, Moore and toroidal cross neighborhoods, and two or three states. The solver finds exact minimum press counts for these configurations and the three cube sizes. For custom graphs with large null spaces it may return a feasible route, clearly labeled. [Mathematical details](docs/math.md) · [Experiment notes](research/README.md) · [Assets](docs/art.md) · [MIT](LICENSE)

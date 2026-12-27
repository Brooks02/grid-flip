# FLIP LAB · 方格翻转实验室

点一格，自己和上下左右一起翻转。**从全白出发，你能用 5 步把九格全变黑吗？**

[打开掌机](https://brooks02.github.io/grid-flip/) · [48 秒实机演示](https://brooks02.github.io/grid-flip/docs/preview.mp4) · [今天的挑战](https://brooks02.github.io/grid-flip/#daily) · [English](README.en.md)

[![落日观测站前的 FLIP LAB 掌机。中间一格被按下，五格变黑。](docs/view/play.jpg)](https://brooks02.github.io/grid-flip/)

<details>
<summary>看一眼第一题的解法</summary>

按四个角和中心，顺序随意。四个角各翻一次，四条边的中点各翻三次，中心翻一次。每格都翻了奇数次。

再试一下按键序列 `1 2 5 2 3 7 9`，然后点掌机下方的「查看我的星轨」。第二步为什么多花了两步？拖动时间轴，可以看到离终点的最少步数从 4 回到了 5。

</details>

**再来一道 [七步挑战](https://brooks02.github.io/grid-flip/#p=AQQAAgAAJYE)。** 目标只有五个黑格，却是 4×4 从全白出发最远的 32 幅图案之一。

## 同一条规则，五种玩法

| 入口 | 可以做什么 |
| --- | --- |
| [掌机](https://brooks02.github.io/grid-flip/) | 3×3 到 12×12，十字、九宫、环形三种规则，黑白或三态。经典、图案、随机、自由和每日挑战都可以玩。 |
| [星核立方](https://brooks02.github.io/grid-flip/#cube) | 拖动立方体，再点一块棱边上的灯。相邻面和展开图会同步改变。三种尺寸分别有 24、54、96 格。 |
| [造物台](https://brooks02.github.io/grid-flip/#make) | 画出目标，印一个字，或给 2 到 32 个点连线。可以检查、修复和分享自己出的题。 |
| [状态星图](https://brooks02.github.io/grid-flip/#atlas-4) | 一颗星代表一整张棋盘。沿金线重放最短路线，或者在 16 个互不相通的星域之间切换。 |
| [实验室](https://brooks02.github.io/grid-flip/#proof) | 动手验证一个无解反例，观察翻转矩阵，查询大棋盘可达率，再训练一个小神经网络。 |

[![立方体与六面展开图](docs/view/cube.jpg)](https://brooks02.github.io/grid-flip/#cube)

[![四阶棋盘的一个星域，含 4096 种状态](docs/view/atlas.jpg)](https://brooks02.github.io/grid-flip/#atlas-4)

## 棋盘越大，能到达的图案占比越小吗？

普通十字、黑白二态、边界不相连时，答案在相邻几个尺寸之间就会改变。

| 边长 | 全部图案 | 从全白能到达 | 可达比例 |
| ---: | ---: | ---: | ---: |
| 3 | 512 | 512 | 100% |
| 4 | 65,536 | 4,096 | 1/16 |
| 5 | 33,554,432 | 8,388,608 | 1/4 |
| 6 | 68,719,476,736 | 68,719,476,736 | 100% |

在 [4×4 实验](https://brooks02.github.io/grid-flip/#proof) 里，盯住带框的八个格子。每次恰好翻转其中两个，所以这八格中黑格数量的奇偶性永远不变。只涂黑其中一格的目标一定无解。

[尺寸图谱](https://brooks02.github.io/grid-flip/#sizes) 能分析行列各为 1 到 10,000 的普通黑白十字棋盘。它直接计算独立约束的数量，无须创建一亿个按钮。具体推导和最短解算法见 [数学说明](docs/math.md)。

## 能教会一个小网络吗？

[打开 AI 训练](https://brooks02.github.io/grid-flip/#learn)，直接开始训练。看过 3×3 的九次点击后，模型在小棋盘上全对，换成 9×9 却可能一次都预测不完整。点「看它错在哪」，可以接手它错判的那道题。

[![训练损失和棋盘预测的并排对照](docs/view/learn.jpg)](https://brooks02.github.io/grid-flip/#learn)

改用跨边界的最短距离，再补一次 5×5 中心点击，结果会怎样？「跑四组对照」会在本机重新训练四个模型。网络预测每次点击的作用范围，线性代数求解器据此规划，真实棋盘负责验算。[实验设计、结果和复现步骤](research/README.md)

## 在自己的电脑上玩

- 下载并解压项目，直接打开 [index.html](index.html)。运行游戏不需要账号、后端、构建工具或外部 CDN。
- 也可以运行 `node tools/bundle.js`，生成独立的 `dist/flip-lab.html`。这一个文件包含场景和可选音乐。
- 在支持离线缓存的浏览器中，先保存棋盘和关卡，再下载场景与音乐。点右上角「？」可查看离线状态。如果某个大文件中断，可以继续玩，重新联网或点「重试离线保存」会补齐缺少的文件。
- 手机横放时，棋盘在左，按键在右。7×7 及以上可按住局部放大，滑动选格，松手翻转。想取消就移出棋盘再松手。放大镜里的虚线框表示另一端绕回来的格子。
- 点场景名或定位图标切换外观，点「轨道 · Orbit」播放音乐。键盘可用 1–9 操作九宫格，方向键和空格选择格子，Z 撤销，Y 恢复，H 提示，R 重来。
- 进度与偏好保存在当前浏览器。旧版同一网站的通关标记和偏好会被读取，旧版 `#state=` 链接仍以自由模式打开。换设备时，可以分享题目，个人记录不会自动同步。

## 分享一道题

用分享键保存 PNG 题卡、放大二维码或复制挑战链接。朋友扫码即可在线打开同一道题，二维码由浏览器本地生成。要离线导入，可以把原图拖进游戏，或从「造物台 → 导入题卡」载入。聊天软件有时会删掉图片中的题码，导入请使用原文件。

通关 3×3 或 4×4 的普通黑白十字题后，还能保存一张星轨卡。图片上会显示步数与路线，内嵌题码只带规则、起点和目标。自定义连线题还会带节点位置和边。

<details>
<summary>更多实机画面</summary>

![造物台画出一颗心](docs/view/studio.jpg)
![星链编辑器中的单向回路](docs/view/arrow.jpg)
![一次七步通关的路线复盘](docs/view/trail.jpg)
![八格奇偶不变量](docs/view/proof.jpg)
![前一百种边长的可达性](docs/view/sizes.jpg)
<img src="docs/view/evening.jpg" width="310" alt="雨夜霓虹城的手机界面">

</details>

## 开发与验证

游戏与求解器采用原生 JavaScript、CSS、Canvas 和 SVG。二维码使用随仓库分发的 [qrcode-generator 1.4.4](js/vendor/qrcode.js)，文件头保留作者和 MIT 许可。推荐使用 Node.js 20 或更新版本运行命令。下列核心测试无第三方依赖。

```sh
node tests/solver.test.js
node tests/torus-exhaustive.js
node tools/bundle.js
```

首条命令也会运行数学和实验测试。第二条可选，用穷举独立核对一道 12×12 三态环形题的全部 129,140,163 组解。浏览器测试需要安装 Python Playwright 和对应浏览器。

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_test.py --web
python tests/browser_test.py --bundle dist/flip-lab.html
python tests/offline_test.py
```

需要跨浏览器检查时，使用 `python -m playwright install firefox webkit` 准备相应内核，再给浏览器测试加上 `--engine firefox` 或 `--engine webkit`。部分内核无法解码单文件内嵌的音频，此时可在场景菜单中保存 MP3。网页版和直接打开源码中的 `index.html` 都使用单独的音乐文件。

提交新静态资源时，同步更新 [离线资源清单和缓存版本](sw.js)。打包脚本会内嵌本地代码和资源，生成文件不提交到仓库。

[数学说明](docs/math.md) · [可复现实验](research/README.md) · [画面与声音](docs/art.md) · [MIT 许可](LICENSE)

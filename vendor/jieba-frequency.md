# 用词对比采用的结巴词表

源文件是 [fxsjy/jieba 的 dict.txt](https://github.com/fxsjy/jieba/blob/67fa2e36e72f69d9134b8a1037b83fbb070b9775/jieba/dict.txt)，固定提交 `67fa2e36e72f69d9134b8a1037b83fbb070b9775`。[MIT 许可全文](https://github.com/fxsjy/jieba/blob/67fa2e36e72f69d9134b8a1037b83fbb070b9775/LICENSE)，Copyright (c) 2013 Sun Junyi。墨文随包保留 `vendor/jieba.LICENSE`。

- `vendor/jieba-frequency.bin` 是原文件的 gzip 压缩副本。顺序、换行、权重和词性代码均保留。源文件共 349,046 行，349,045 个不同词形。对重复词形取首次出现的行。
- 这里的数字是结巴分词词典权重。它不能换算成现代汉语每万字频率，也不能据此判定生僻程度。未收录显示横线，不作零频处理。换成自选对照书后，排序使用该书实测的字面频率。
- 可在应用中展开「原词表记录」，按行号核对词形、权重和词性。GitHub 若未显示大文件，可从[原始文本](https://raw.githubusercontent.com/fxsjy/jieba/67fa2e36e72f69d9134b8a1037b83fbb070b9775/jieba/dict.txt)下载后按行查看。
- 原始文件 SHA-256 为 `7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8`。
- 压缩文件 SHA-256 为 `9ba4dd7f31edc3cf8232a7de4e4617f1e0d152a6b64304a7814a7b4ae86c356a`。
- 仓库中运行 `node scripts/prepare-frequency.mjs` 可离线校验上述两个摘要。向脚本传入未修改的 dict.txt 路径可重新生成，或用 `--download` 下载固定提交并校验。发布版使用 Node v24.14.1 和 zlib 1.3.1-e00f703，gzip 压缩等级 9。

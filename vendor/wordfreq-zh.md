# 中文通用词频参考表

本数据文件 `wordfreq-zh.bin` 由墨文项目从 Robyn Speer 的 [wordfreq 3.1.1](https://pypi.org/project/wordfreq/3.1.1/#license) 中文大词表制作，依原项目的数据条款以 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 单独发布。墨文 MIT 许可不涵盖此词表。转发或改编数据请保留署名、来源、许可及修改说明，并按相同条款分享改编数据。上游没有为墨文背书。原项目代码未随包分发。

**数据来源与署名**　Robyn Speer, [wordfreq](https://github.com/rspeer/wordfreq), [项目 DOI](https://doi.org/10.5281/zenodo.7199437)。感谢上游列明的 [Google Books Ngram Viewer](https://books.google.com/ngrams)、[Leeds Internet Corpus](http://corpus.leeds.ac.uk/list.html)（University of Leeds Centre for Translation Studies）、[Wikipedia 贡献者](https://www.wikipedia.org/)、[ParaCrawl](https://paracrawl.eu/)、[OPUS OpenSubtitles 2018](https://opus.nlpl.eu/OpenSubtitles/)，特别感谢 [OpenSubtitles](https://www.opensubtitles.org/)。上游还包含社交媒体的聚合统计。各语言使用的语料组合不同。

[SUBTLEX](http://crr.ugent.be/programs-data/subtitle-frequencies) 是可免费获取的数据。中文来源为 Cai, Q. & Brysbaert, M. (2010), [SUBTLEX-CH, Chinese word and character frequencies based on film subtitles](https://doi.org/10.1371/journal.pone.0010729)。一并致谢 SUBTLEX-US（Brysbaert & New）、SUBTLEX-UK（van Heuven, Mandera, Keuleers & Brysbaert）、SUBTLEX-DE（Brysbaert, Buchmeier, Conrad, Jacobs, Bölte & Böhl）、SUBTLEX-NL（Keuleers, Brysbaert & New）。完整参考文献见 [wordfreq 发布说明](https://pypi.org/project/wordfreq/3.1.1/)。

## 修改与核对

- 原始 wheel 是 `wordfreq-3.1.1-py3-none-any.whl`，SHA-256 为 `4b1c6ecffc6198be3396d5cf871c4423ca71c907c231348d352dd54d62b97473`。取其中 `wordfreq/data/large_zh.msgpack.gz`，保留由 1 到 8 个 U+3400 至 U+9FFF 字符组成的词形。保留原顺序，将第 i 个频率桶（从零计）的值转换为 `900 - i`。只使用数值和词形。
- 词表共有 296,708 行。解压 gzip 后以 UTF-8 读取。每行是词形、制表符、Zipf 值乘 100 后的整数。应用中可展开「入选依据」按词形和行号核对。Zipf 是每十亿词估计次数的以 10 为底的对数。数值越大越常见，差 1 约为十倍。语域、分词和作品年代都会带来偏差。未收录表示缺少数据。
- 解压后 SHA-256 为 `d0d9676a9631355c27db8f7bcef350fc19af874815a357e91290cedbec7bec75`。随附 gzip 的 SHA-256 为 `918caa878c64617e6c93a085ab9b3f29371a798e9bca596c6585b9885af9416a`。
- 在仓库运行 `python scripts/prepare-wordfreq.py` 可离线校验，安装 msgpack 后附加完整 wheel 路径可重建。发布文件使用 Python 3.13.9 与 zlib 1.2.13。其他压缩器生成的 gzip 可能不同，需核对摘要。

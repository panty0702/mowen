# 墨文离线阅读词典

`vendor/reading-zh.bin` 以及各版本中带哈希的同名资源为单独的数据文件。辞书衍生数据按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。墨文程序代码仍采用 MIT 许可。

- 词目、拼音及简释由[中文维基词典贡献者](https://zh.wiktionary.org/wiki/)集体创作。[版权说明](https://zh.wiktionary.org/zh-hans/Wiktionary:版权信息)。应用在注解及摘录表格内链接到对应原词条，可逐条查看历史及作者。原词条网址由 `https://zh.wiktionary.org/wiki/` 加 URL 编码的原词头组成。
- 取自 [Kaikki.org 汉语数据集](https://kaikki.org/zhwiktionary/%E6%BC%A2%E8%AA%9E/index.html)，基于 2026-12-01 中文维基词典快照，由 [Wiktextract](https://github.com/tatuylonen/wiktextract) 于 2026-12-18 提取。[原始 JSONL](https://kaikki.org/zhwiktionary/%E6%BC%A2%E8%AA%9E/kaikki.org-dictionary-%E6%BC%A2%E8%AA%9E.jsonl)。提取工具引用见 [Tatu Ylonen, Wiktextract, LREC 2022](https://aclanthology.org/2022.lrec-1.140/)。
- 本项目筛选汉语条目及较短的义项，移除例句、引文和格式，选取普通话拼音，使用 OpenCC 转简，保留原词头。一个词可能有多种读音和意思，这里仅选取部分供读者核对。自动处理可能造成歧义。数据不代表上述项目或贡献者的推荐。
- 参考 [jieba 词典](https://raw.githubusercontent.com/fxsjy/jieba/master/jieba/dict.txt)的词性、频次区间，并从中补充仅供发现短语的索引。该部分出自 Sun Junyi 和贡献者，原许可见 `vendor/jieba.LICENSE`（MIT）。词频仅作筛选线索。
- `scripts/build-reading-dictionary.py` 记录了输入文件校验值和处理步骤。运行需要 Python 3.11+ 和 opencc-python-reimplemented 0.1.7。普通构建直接使用仓库内的词典，无需下载或运行预处理。格式为 gzip 压缩的 UTF-8 JSON 数组，每条依次为简体词头、原词头（相同则空）、提示类别、简释、拼音。F 类仅来自 jieba，无释义。

引用或再分发辞书衍生数据时，请保留原词条、作者署名、许可链接及修改说明。应用内独立撰写的写作提示、典籍索引及用户自己的作品不属于这个数据文件。

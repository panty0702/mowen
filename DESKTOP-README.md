# 墨文 Windows 桌面版

## 安装与升级

在 [v0.3.0 发布页](https://github.com/panty0702/mowen/releases/tag/v0.3.0) 选择一个 Windows x64 文件。两种版本均已包含运行环境，无需安装 Node.js 或启动本地网页服务。

| 文件 | 使用方法 |
| --- | --- |
| [Mowen-Setup-0.3.0-x64.exe](https://github.com/panty0702/mowen/releases/download/v0.3.0/Mowen-Setup-0.3.0-x64.exe) | 运行安装程序，按向导安装，之后从开始菜单或快捷方式启动。 |
| [Mowen-Portable-0.3.0-x64.zip](https://github.com/panty0702/mowen/releases/download/v0.3.0/Mowen-Portable-0.3.0-x64.zip) | 解压到一个新文件夹，双击其中的 `Mowen.exe`。要移动程序请移动整个文件夹。 |

两个版本共用当前 Windows 用户的作品目录。**免安装版只免去安装步骤，书稿不会随压缩包移动。** 换电脑时请使用 JSON 备份。当前版本需要手动更新。

升级前先在「我的作品」中导出备份并退出旧版。启动新版后检查原来的作品与章节。不要让旧版和新版同时编辑同一份数据，旧版无法保存新增的词云收藏和词典设置。

## 校验下载文件

v0.3.0 尚未进行代码签名，Windows 可能提示发行者未知。请确认下载来源，在下载目录打开 PowerShell，按实际下载的文件选择对应命令。

```powershell
Get-FileHash .\Mowen-Setup-0.3.0-x64.exe -Algorithm SHA256
Get-FileHash .\Mowen-Portable-0.3.0-x64.zip -Algorithm SHA256
```

将输出与发布页的 [SHA256SUMS.txt](https://github.com/panty0702/mowen/releases/download/v0.3.0/SHA256SUMS.txt) 逐位比较，大小写不影响结果。校验值不同请勿运行。哈希值用于核对文件完整性，无法替代发行者签名。

## 从浏览器版迁移

可使用 [官网网页版](https://panty0702.github.io/mowen/app/) 在线写作。网页版、桌面版和本机开发服务器的作品库互相独立，跨端时请使用完整备份。

1. 在原浏览器里使用原来的访问地址打开墨文，在「我的作品 → 备份」导出完整 JSON。仅导出 TXT 会缺少设定、素材等内容。
2. 启动桌面版，打开「我的作品 → 导入备份」。导入会创建作品副本，保留原有作品。
3. 检查章节、人物、封面、研习收藏和摘录本。按需重新配置模型密钥。浏览器版和桌面版的存储相互独立。

v0.3.0 新增[原文研读与摘录](./词云使用指南.md#在原文里找只出现一次的好词句)。可在「词云研习室」或「拆书与风格库」进入「阅读原文」。查词、典籍比对和划线在本机完成，点击文献链接才会打开外部网页。旧版不识别划线和阅读进度，请先导出完整备份，避免跨版本来回保存。

## 保存与恢复

点击窗口左下角「我的创作空间 → 数据与备份目录」打开数据文件夹，默认路径为 `%APPDATA%\Mowen\data`。

- `workspace.json` 是当前作品库，`workspace.previous.json` 是上一版。作品库上限为 150 MB，包含导入的参考书和封面。
- 每次启动后的首次写入会触发快照。之后有变更且距上次快照已满 15 分钟时再次保存，`backups` 最多保留 20 份。可以点击「立即备份」手动生成。
- 主文件损坏时，应用会尝试读取上一版和历史快照。自动恢复失败时请先复制整个数据目录，再从已知完好的备份恢复，保留损坏的原文件供排查。
- 作品和历史备份都是明文。请等到显示「已保存到本机」再退出，并定期将完整 JSON 备份另存到安全位置。

## 在线功能

普通写作、本地预置封面、词云分析与本地备份不需要联网。使用在线写作、审稿、拆书或封面生成时，应用会把所需资料发送给你配置的模型服务。模型调用可能收费。

连接配置通过 Electron safeStorage 使用系统加密并保存在 `connections.enc`，不会进入作品 JSON。无法使用加密服务时不会降级为明文保存。请勿共享此文件，更换系统账户后可能需要重新输入密钥。

## 桌面开发与打包

先按 [源码说明](./README.md#从源码运行) 安装依赖，然后在项目根目录使用 PowerShell。

```powershell
npm run desktop:build
npm run desktop:dev
```

关闭开发窗口后，可构建安装包、验证打包版并生成免安装压缩包与校验文件。

```powershell
npm run desktop:package
npm run test:desktop
.\scripts\archive-windows.ps1
```

- 修改源码后需重新运行 `npm run desktop:build`。打包命令使用 `desktop-dist` 的现有构建结果，输出到 `release`。
- 首次运行可能需要下载 Electron 与 NSIS。若 Electron 下载不完整，可运行 `node scripts/provision-electron.mjs` 重新下载并验证依赖包内固定的 SHA-256。
- `tests/native.e2e.mjs` 用临时用户目录和模拟的旧版作品验证打包程序。该测试不执行安装器，也不覆盖真实作品。正式发行前仍需在干净的 Windows 环境验证完整安装、升级和卸载流程。

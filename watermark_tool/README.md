# 现场照片水印工具开发说明

[返回首页查看使用方法和 Excel 填写示例](../README.md)

以下 PowerShell 命令从仓库根目录开始。先进入工具目录，后续命令均在该目录执行。

```powershell
Set-Location watermark_tool
python server.py --version
python server.py
```

## 运行配置

`server.py` 使用 Python 标准库提供静态文件服务，默认打开浏览器。按 `Ctrl+C` 停止服务。以下环境变量可在启动前设置。

| 环境变量 | 默认行为 | 设置方式 |
| --- | --- | --- |
| `WATERMARK_PORT` | 系统分配空闲端口 | 指定端口号。如果已被占用，自动换用空闲端口 |
| `WATERMARK_OPEN_BROWSER` | 启动后打开默认浏览器 | 设为 `0` 可关闭自动打开功能 |

三个工作区共用 [固定模板](assets/watermark-template.png)、[文字解析](bulk-text-parser.mjs)、[模板绘制](template-render.mjs) 和 [照片合成](photo-composition.mjs)。工作簿导入分别由 [单图解析器](batch-workbook.mjs) 和 [双图解析器](dual-batch-workbook.mjs) 处理，导出共用 [WPS 单元格图片生成器](batch-cell-image-workbook.mjs)。

## 字段选择与排版

每个工作区各自创建[字段选择控件](field-selector.mjs)。默认全选，至少保留一项。切换工作区保留选择，清空当前工作区恢复全选。改选会清除照片核对状态。

- `renderWatermark` 按原顺序从内置清晰版提取标题和标签。七行保持原版，六行均分下方信息区，一至五行的高度为 `408 + round(行数 × 1064 / 6)`，宽度始终为 1728 像素。预览和导出按水印的实际宽高合成。
- 解析保留全部已识别的值。精简文字逐行写字段名，旧七项输入继续可用。单张允许部分填写，重新识别文字时替换整条记录。缺项和超宽检查只看已选字段。
- 两种批量模式共用[导入和预览状态](batch-session.mjs)以及[水印文字校验](workbook-watermark-validation.mjs)。整批使用同一组选择，双批量分别校验两张照片。改选时复用原始行和图片检查结果。已选项须全部有效，未知文字与图片错误仍会阻止导出。导出期间锁定选项。

## 运行测试

建议使用 Python 3.12 和 Node.js 24。单元测试使用各自的内置测试框架，无需安装 npm 依赖。

```powershell
python -m unittest discover -s tests -p "*_test.py"
node --test "tests/*.test.mjs"
```

Windows 上可以使用 Microsoft Edge 验证三种模式的完整操作流程。若 Edge 安装在其他位置，可将 `EDGE_PATH` 设为 `msedge.exe` 的绝对路径。

```powershell
$env:WATERMARK_OPEN_BROWSER = "0"
node tests/browser-workflow.smoke.mjs
```

测试会使用合成工作簿。仓库根目录的 `img/` 可放本机专用的参考样本，运行工具不依赖该目录。请勿提交实拍照片或业务工作簿。

布局单测遍历 127 种非空组合。Edge 会核对原版、精简版和导出图片的像素。有本地无天气参考图时会额外对照六行位置。可在 PowerShell 中运行以下命令，验证没有本地样本时的流程。

```powershell
$env:WATERMARK_TEST_NO_LOCAL_SAMPLES = "1"
node --test "tests/*.test.mjs"
node tests/browser-workflow.smoke.mjs
Remove-Item Env:WATERMARK_TEST_NO_LOCAL_SAMPLES
```

## 打包 Windows 便携版

使用 Windows x64 和 64 位 Python。在打包前确认版本号，**重复使用同一个版本号会覆盖该版本的目录和 ZIP 文件**。如需保留已有版本，请使用新版本号，并同步更新 [app-version.txt](app-version.txt) 中的源码版本。

```powershell
python -m pip install -r requirements-build.txt
.\build-portable.ps1 -Version 4.0.0
```

打包完成后可以检查生成的压缩包。

```powershell
.\tests\portable-smoke.ps1 -ArchivePath .\dist\WatermarkTool-v4.0.0-win-x64.zip
```

分发时请提供整个 ZIP。解压后的版本目录中包含 [使用说明](PORTABLE-README.txt)、`WatermarkTool\WatermarkTool.exe` 和运行所需的 `_internal` 目录。便携版未签名，仅在确认来源可信后运行。

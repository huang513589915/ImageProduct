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

## 打包 Windows 便携版

使用 Windows x64 和 64 位 Python。在打包前确认版本号，**重复使用同一个版本号会覆盖该版本的目录和 ZIP 文件**。如需保留已有版本，请使用新版本号，并同步更新 [app-version.txt](app-version.txt) 中的源码版本。

```powershell
python -m pip install -r requirements-build.txt
.\build-portable.ps1 -Version 3.0.0
```

打包完成后可以检查生成的压缩包。

```powershell
.\tests\portable-smoke.ps1 -ArchivePath .\dist\WatermarkTool-v3.0.0-win-x64.zip
```

分发时请提供整个 ZIP。解压后的版本目录中包含 [使用说明](PORTABLE-README.txt)、`WatermarkTool\WatermarkTool.exe` 和运行所需的 `_internal` 目录。便携版未签名，仅在确认来源可信后运行。

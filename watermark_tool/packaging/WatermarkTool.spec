# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path
import os
import sys


APP_ROOT = Path(SPECPATH).resolve().parent
VERSION_INFO = Path(os.environ.get("WATERMARK_VERSION_INFO", APP_ROOT / ".build" / "version_info.txt"))
APP_VERSION_FILE = VERSION_INFO.parent / "app-version.txt"

datas = [
    (str(APP_ROOT / "assets" / "vendor" / "fflate-LICENSE.txt"), "watermark_tool/assets/vendor"),
]
python_license = Path(sys.base_prefix) / "LICENSE.txt"
if python_license.is_file():
    datas.append((str(python_license), "licenses/python"))
for source in APP_ROOT.rglob("*"):
    if not source.is_file():
        continue
    relative = source.relative_to(APP_ROOT)
    if any(part in {"tests", "__pycache__", ".build", "dist", "packaging"} for part in relative.parts):
        continue
    if source.suffix.lower() not in {".html", ".css", ".mjs", ".png", ".js", ".json", ".svg", ".ico"}:
        continue
    destination = Path("watermark_tool") / relative.parent
    datas.append((str(source), str(destination)))

if APP_VERSION_FILE.is_file():
    datas.append((str(APP_VERSION_FILE), "watermark_tool"))

a = Analysis(
    [str(APP_ROOT / "server.py")],
    pathex=[str(APP_ROOT)],
    binaries=[],
    datas=datas,
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="WatermarkTool",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(APP_ROOT / "assets" / "app-icon.ico"),
    version=str(VERSION_INFO),
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name="WatermarkTool",
)

from functools import partial
import os
from pathlib import Path
import signal
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


HOST = "127.0.0.1"
APP_NAME = "现场照片水印工具"


def application_version():
    bundle_root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    version_files = [bundle_root / "watermark_tool" / "app-version.txt", Path(__file__).resolve().parent / "app-version.txt"]
    for version_file in version_files:
        try:
            value = version_file.read_text(encoding="utf-8").strip()
        except OSError:
            continue
        if value:
            return value
    return "1.0.0"


APP_VERSION = application_version()


def application_root():
    """Return the static asset root for source and PyInstaller execution."""
    bundle_root = getattr(sys, "_MEIPASS", None)
    if bundle_root:
        bundled_root = Path(bundle_root) / "watermark_tool"
        if bundled_root.is_dir():
            return bundled_root
    return Path(__file__).resolve().parent


ROOT = application_root()


def requested_port():
    try:
        value = int(os.environ.get("WATERMARK_PORT", "0"))
    except ValueError:
        return 0
    return value if 0 <= value <= 65535 else 0


class WatermarkHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def create_server(port=None, root=None):
    """Create a loopback-only server, falling back to an OS-selected port."""
    selected_port = requested_port() if port is None else int(port)
    directory = str(root or ROOT)
    handler = partial(SimpleHTTPRequestHandler, directory=directory)
    try:
        return WatermarkHTTPServer((HOST, selected_port), handler)
    except OSError:
        if selected_port == 0:
            raise
        return WatermarkHTTPServer((HOST, 0), handler)


def server_url(server):
    return f"http://{server.server_address[0]}:{server.server_address[1]}/"


def _request_shutdown(server):
    # shutdown() must run outside serve_forever()'s thread on Windows.
    threading.Thread(target=server.shutdown, name="watermark-shutdown", daemon=True).start()


def _pause_if_interactive():
    try:
        if sys.stdin.isatty():
            input("Press Enter to close this window.")
    except (EOFError, OSError):
        pass


def run(open_browser=True, port=None, root=None):
    asset_root = Path(root or ROOT)
    if not asset_root.is_dir():
        raise RuntimeError(f"应用资源目录不存在：{asset_root}")
    server = create_server(port=port, root=asset_root)
    address = server_url(server)
    previous_handlers = {}
    signals = [signal.SIGINT, signal.SIGTERM]
    if hasattr(signal, "SIGBREAK"):
        signals.append(signal.SIGBREAK)
    for signum in signals:
        try:
            previous_handlers[signum] = signal.getsignal(signum)
            signal.signal(signum, lambda _signal, _frame: _request_shutdown(server))
        except (ValueError, OSError):
            # Signal handlers are only available from the main thread.
            pass

    print(f"Photo Watermark Tool v{APP_VERSION} running: {address}", flush=True)
    print("Close this window to stop the local service.", flush=True)
    if open_browser and os.environ.get("WATERMARK_OPEN_BROWSER", "1").lower() not in {"0", "false", "no"}:
        timer = threading.Timer(0.4, lambda: webbrowser.open(address))
        timer.daemon = True
        timer.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        for signum, handler in previous_handlers.items():
            try:
                signal.signal(signum, handler)
            except (ValueError, OSError):
                pass
    return address


def main():
    if "--version" in sys.argv:
        print(f"Photo Watermark Tool v{APP_VERSION}")
        return 0
    try:
        run()
    except OSError as error:
        print(f"Unable to start the local service: {error}", file=sys.stderr, flush=True)
        _pause_if_interactive()
        return 1
    except RuntimeError as error:
        print(f"Unable to start the local application: {error}", file=sys.stderr, flush=True)
        _pause_if_interactive()
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

import http.client
import io
from pathlib import Path
import socket
import sys
import threading
import unittest
from contextlib import redirect_stderr
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server  # noqa: E402


class ServerLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.server = None
        self.thread = None

    def tearDown(self):
        if self.server is not None:
            self.server.shutdown()
            self.server.server_close()
        if self.thread is not None:
            self.thread.join(timeout=2)

    def start(self, port=0):
        self.server = server.create_server(port=port)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        return self.server.server_address[1]

    def request(self, path):
        connection = http.client.HTTPConnection(server.HOST, self.server.server_address[1], timeout=3)
        connection.request("GET", path)
        response = connection.getresponse()
        body = response.read()
        connection.close()
        return response.status, body

    def test_uses_loopback_and_serves_application_assets(self):
        port = self.start()
        self.assertEqual(self.server.server_address[0], server.HOST)
        self.assertGreater(port, 0)
        status, index = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn("现场照片水印工具".encode(), index)
        status, template = self.request("/assets/watermark-template.png")
        self.assertEqual(status, 200)
        self.assertTrue(template.startswith(b"\x89PNG"))
        status, zip_library = self.request("/assets/vendor/fflate.browser.js")
        self.assertEqual(status, 200)
        self.assertIn(b"zipSync", zip_library)

    def test_falls_back_when_requested_port_is_occupied(self):
        occupied = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        occupied.bind((server.HOST, 0))
        occupied.listen(1)
        requested = occupied.getsockname()[1]
        try:
            port = self.start(requested)
            self.assertNotEqual(port, requested)
            self.assertEqual(self.server.server_address[0], server.HOST)
        finally:
            occupied.close()

    def test_shutdown_releases_the_port(self):
        port = self.start()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.server = None
        self.thread = None
        with self.assertRaises((ConnectionRefusedError, TimeoutError, OSError)):
            with socket.create_connection((server.HOST, port), timeout=0.5):
                pass

    def test_startup_failure_reports_a_clear_error(self):
        output = io.StringIO()
        with patch.object(server, "run", side_effect=OSError("test bind failure")):
            with patch.object(server.sys, "stdin", io.StringIO("")):
                with redirect_stderr(output):
                    status = server.main()
        self.assertEqual(status, 1)
        self.assertIn("Unable to start", output.getvalue())
        self.assertIn("test bind failure", output.getvalue())


if __name__ == "__main__":
    unittest.main()

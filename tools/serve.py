#!/usr/bin/env python3
"""Local dev HTTP server for the H5 game template."""
import functools, http.server, mimetypes, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/webp", ".webp")

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

class QuietServer(http.server.ThreadingHTTPServer):
    request_queue_size = 64
    allow_reuse_address = True

def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8195
    server = QuietServer(("127.0.0.1", port), functools.partial(Handler, directory=ROOT))
    print(f"H5 game server running at http://127.0.0.1:{port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")

if __name__ == "__main__":
    main()

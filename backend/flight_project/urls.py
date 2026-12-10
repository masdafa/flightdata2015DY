from pathlib import Path

from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, HttpResponse, HttpResponseNotFound
from django.urls import include, path, re_path

admin.site.site_header = "FlightPulse 2015 — Admin Data Penerbangan"
admin.site.site_title = "FlightPulse 2015 Admin"
admin.site.index_title = "Manajemen Pengguna & Riwayat Upload Dataset"


def serve_spa(request):
    """Serve built React SPA index.html when running via Django directly."""
    index_file = Path(settings.FRONTEND_DIST_DIR) / "index.html"
    if index_file.exists():
        return FileResponse(open(index_file, "rb"), content_type="text/html; charset=utf-8")
    return HttpResponse(
        "<h1>FlightPulse 2015 Django API Aktif</h1>"
        "<p>Jalankan <code>npm run build --prefix frontend</code> atau buka Vite dev server di port 5173.</p>",
        content_type="text/html; charset=utf-8",
    )


def serve_asset(request, asset_path: str):
    """Serve Vite built static assets with explicit MIME types."""
    target = (Path(settings.FRONTEND_DIST_DIR) / "assets" / asset_path).resolve()
    assets_root = (Path(settings.FRONTEND_DIST_DIR) / "assets").resolve()
    if not str(target).startswith(str(assets_root)) or not target.is_file():
        return HttpResponseNotFound("Asset not found")
    ext = target.suffix.lower()
    mime_map = {
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".json": "application/json; charset=utf-8",
        ".png": "image/png",
        ".woff2": "font/woff2",
    }
    return FileResponse(open(target, "rb"), content_type=mime_map.get(ext))


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("analytics.urls")),
    re_path(r"^assets/(?P<asset_path>.+)$", serve_asset),
    path("", serve_spa),
]

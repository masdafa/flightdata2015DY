from django.urls import path
from . import views

urlpatterns = [
    # Auth
    path("auth/login", views.login_view, name="api-login"),
    path("auth/logout", views.logout_view, name="api-logout"),
    path("auth/me", views.me_view, name="api-me"),
    # Core Analytics
    path("meta", views.meta_view, name="api-meta"),
    path("summary", views.summary_view, name="api-summary"),
    path("airlines", views.airlines_view, name="api-airlines"),
    path("airports", views.airports_view, name="api-airports"),
    path("hourly-risk", views.hourly_risk_view, name="api-hourly-risk"),
    path("monthly-trends", views.monthly_trends_view, name="api-monthly-trends"),
    path("delay-causes", views.delay_causes_view, name="api-delay-causes"),
    path("routes", views.routes_view, name="api-routes"),
    path("distribution", views.distribution_view, name="api-distribution"),
    path("eda", views.eda_view, name="api-eda"),
    path("insights", views.insights_view, name="api-insights"),
    path("benchmark", views.benchmark_view, name="api-benchmark"),
    # Export CSV & PDF
    path("export/csv", views.export_csv_view, name="api-export-csv"),
    path("export/pdf", views.export_pdf_view, name="api-export-pdf"),
    # Admin Data Management
    path("admin/upload-csv", views.admin_upload_csv_view, name="api-admin-upload-csv"),
    path("admin/demo-clean", views.admin_demo_pandas_clean_view, name="api-admin-demo-clean"),
    path("admin/rebuild-olap", views.admin_rebuild_olap_view, name="api-admin-rebuild-olap"),
    path("admin/logs", views.admin_logs_view, name="api-admin-logs"),
    path("admin/download-raw", views.admin_download_raw_view, name="api-admin-download-raw"),
]

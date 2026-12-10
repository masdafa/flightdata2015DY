from django.contrib import admin
from .models import DatasetUploadLog


@admin.register(DatasetUploadLog)
class DatasetUploadLogAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "filename",
        "mode",
        "uploaded_by",
        "rows_raw",
        "duplicates_removed",
        "missing_values_handled",
        "rows_clean",
        "status",
        "created_at",
    )
    list_filter = ("mode", "status", "created_at")
    search_fields = ("filename", "notes", "uploaded_by__username")
    readonly_fields = ("created_at",)

from django.conf import settings
from django.db import models


class DatasetUploadLog(models.Model):
    MODE_CHOICES = [
        ("preview", "Preview Pembersihan Pandas"),
        ("append", "Tambah ke Dataset Aktif"),
        ("replace", "Ganti Dataset Aktif"),
        ("restore", "Pulihkan Dataset Asli 2015"),
        ("rebuild", "Rebuild OLAP Cubes"),
    ]

    filename = models.CharField(max_length=255)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="dataset_uploads",
    )
    mode = models.CharField(max_length=20, choices=MODE_CHOICES, default="preview")
    rows_raw = models.BigIntegerField(default=0)
    duplicates_removed = models.BigIntegerField(default=0)
    missing_values_handled = models.BigIntegerField(default=0)
    rows_clean = models.BigIntegerField(default=0)
    status = models.CharField(max_length=32, default="success")
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Log Upload & Pembersihan Dataset"
        verbose_name_plural = "Log Upload & Pembersihan Dataset"

    def __str__(self) -> str:
        return f"{self.filename} ({self.mode}) — {self.rows_clean:,} baris bersih"

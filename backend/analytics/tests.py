import io
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient


class FlightAnalyticsFullTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.student = User.objects.create_user(
            username="dafa",
            password="dafa123",
            first_name="Dafa Naufal",
            last_name="Yunidar",
        )
        self.admin = User.objects.create_superuser(
            username="admin",
            password="admin123",
            email="admin@test.local",
        )
        self.student_token = Token.objects.create(user=self.student)
        self.admin_token = Token.objects.create(user=self.admin)

    def test_auth_login_me_and_logout(self):
        res = self.client.post("/api/auth/login", {"username": "dafa", "password": "dafa123"}, format="json")
        self.assertEqual(res.status_code, 200)
        token = res.json()["token"]
        self.assertFalse(res.json()["user"]["is_admin"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        me = self.client.get("/api/auth/me")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["user"]["full_name"], "Dafa Naufal Yunidar")

        out = self.client.post("/api/auth/logout")
        self.assertEqual(out.status_code, 200)

    def test_meta_summary_and_wilayah_filter(self):
        meta = self.client.get("/api/meta").json()
        self.assertEqual(len(meta["airlines"]), 14)
        self.assertEqual(len(meta["airports"]), 322)
        self.assertGreater(len(meta["states"]), 40)

        res_all = self.client.get("/api/summary")
        self.assertEqual(res_all.status_code, 200)
        self.assertEqual(res_all.json()["kpis"]["total_flights"], 5819079)

        res_ca = self.client.get("/api/summary?state=CA")
        self.assertEqual(res_ca.status_code, 200)
        self.assertGreater(res_ca.json()["kpis"]["total_flights"], 500000)
        self.assertLess(res_ca.json()["kpis"]["total_flights"], 5819079)

    def test_eda_distribution_and_correlational_insights(self):
        dist = self.client.get("/api/distribution?month=1")
        self.assertEqual(dist.status_code, 200)
        self.assertGreater(len(dist.json()["histogram"]), 5)
        self.assertEqual(len(dist.json()["boxplot"]), 14)

        eda = self.client.get("/api/eda?month=1")
        self.assertEqual(eda.status_code, 200)
        eda_data = eda.json()
        self.assertEqual(len(eda_data["descriptive_stats"]), 7)
        self.assertEqual(len(eda_data["outliers"]), 7)
        self.assertEqual(len(eda_data["correlation"]["matrix"]), 7)

        ins = self.client.get("/api/insights?month=1")
        self.assertEqual(ins.status_code, 200)
        findings = ins.json()["findings"]
        self.assertEqual(len(findings), 5)
        # Verify Rubric #6: strictly correlational language, NEVER "menyebabkan"
        combined_text = " ".join(f["title"] + " " + f["finding"] for f in findings).lower()
        self.assertNotIn("menyebabkan", combined_text)
        self.assertIn("berhubungan", combined_text)

    def test_export_csv_and_pdf(self):
        csv_res = self.client.get("/api/export/csv?dataset=airlines&month=1")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertIn("airline_code", csv_res.content.decode("utf-8-sig"))

        pdf_res = self.client.get("/api/export/pdf?month=1")
        self.assertEqual(pdf_res.status_code, 200)
        self.assertEqual(pdf_res["Content-Type"], "application/pdf")
        self.assertTrue(pdf_res.content.startswith(b"%PDF"))

    def test_admin_permissions_and_pandas_csv_upload_preview(self):
        # Student should get 403 Forbidden
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.student_token.key}")
        denied = self.client.get("/api/admin/logs")
        self.assertEqual(denied.status_code, 403)

        # Admin can upload CSV & run Pandas cleaning pipeline (preview mode)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.admin_token.key}")
        sample_csv = (
            "YEAR,MONTH,DAY,DAY_OF_WEEK,AIRLINE,ORIGIN_AIRPORT,DESTINATION_AIRPORT,SCHEDULED_DEPARTURE,DEPARTURE_DELAY,ARRIVAL_DELAY,DISTANCE,CANCELLED,DIVERTED\n"
            "2015,6,15,1,NK,ORD,LGA,1830,40,55,733,0,0\n"
            "2015,6,15,1,NK,ORD,LGA,1830,40,55,733,0,0\n"
            "2015,6,15,1,DL,ATL,LAX,0615,-2,-10,1947,0,0\n"
            "2015,6,15,1,AA,JFK,ORD,1900,,,740,1,0\n"
        ).encode("utf-8")
        upload = SimpleUploadedFile("test_sample.csv", sample_csv, content_type="text/csv")
        res = self.client.post("/api/admin/upload-csv", {"file": upload, "mode": "preview"}, format="multipart")
        self.assertEqual(res.status_code, 200)
        report = res.json()["cleaning_report"]
        self.assertEqual(report["rows_raw"], 4)
        self.assertEqual(report["duplicates_removed"], 1)
        self.assertEqual(report["rows_clean"], 3)

        logs_res = self.client.get("/api/admin/logs")
        self.assertEqual(logs_res.status_code, 200)
        self.assertEqual(len(logs_res.json()["logs"]), 1)

    def test_benchmark_and_spa(self):
        bench = self.client.get("/api/benchmark")
        self.assertEqual(bench.status_code, 200)
        self.assertTrue(bench.json()["exact_match"])

        root = self.client.get("/")
        self.assertEqual(root.status_code, 200)
        self.assertIn("text/html", root["Content-Type"])

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from rest_framework.authtoken.models import Token


class Command(BaseCommand):
    help = "Seed default Mahasiswa (dafa) and Admin (admin) accounts for FlightPulse 2015."

    def handle(self, *args, **options):
        User = get_user_model()

        admin_user, created = User.objects.get_or_create(
            username="admin",
            defaults={
                "first_name": "Admin",
                "last_name": "FlightPulse",
                "email": "admin@flightpulse.local",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        admin_user.is_staff = True
        admin_user.is_superuser = True
        admin_user.set_password("admin123")
        admin_user.save()
        Token.objects.get_or_create(user=admin_user)
        self.stdout.write(
            self.style.SUCCESS(
                f"Admin user {'created' if created else 'updated'}: username=admin / password=admin123"
            )
        )

        student_user, created = User.objects.get_or_create(
            username="dafa",
            defaults={
                "first_name": "Dafa Naufal",
                "last_name": "Yunidar",
                "email": "dafa.14022300026@student.local",
                "is_staff": False,
                "is_superuser": False,
            },
        )
        student_user.first_name = "Dafa Naufal"
        student_user.last_name = "Yunidar"
        student_user.is_staff = False
        student_user.is_superuser = False
        student_user.set_password("dafa123")
        student_user.save()
        Token.objects.get_or_create(user=student_user)
        self.stdout.write(
            self.style.SUCCESS(
                f"Student user {'created' if created else 'updated'}: username=dafa / password=dafa123"
            )
        )

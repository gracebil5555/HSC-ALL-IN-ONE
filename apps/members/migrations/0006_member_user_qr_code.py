from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('members', '0005_membertransferrequest'),
    ]

    operations = [
        migrations.AddField(
            model_name='member',
            name='qr_code',
            field=models.UUIDField(blank=True, editable=False, null=True, unique=True),
        ),
        migrations.AddField(
            model_name='member',
            name='user',
            field=models.OneToOneField(
                blank=True,
                help_text="Compte utilisateur lié (pour l'App Mobile Membre).",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='member_profile',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]

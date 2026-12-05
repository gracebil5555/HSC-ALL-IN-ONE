from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('campuses', '0001_initial'),
        ('patrimoine', '0004_asset_multicurrency'),
    ]

    operations = [
        migrations.CreateModel(
            name='MonthlyInventory',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('month_year', models.CharField(help_text='Format YYYY-MM (ex: 2026-12)', max_length=7)),
                ('status', models.CharField(choices=[('IN_PROGRESS', 'En cours'), ('SUBMITTED', 'Soumis pour validation'), ('VALIDATED_PASTOR', 'Validé par le Pasteur')], default='IN_PROGRESS', max_length=20)),
                ('notes', models.TextField(blank=True)),
                ('validated_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('campus', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(class)s_set', to='campuses.campus')),
                ('conducted_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='conducted_inventories', to=settings.AUTH_USER_MODEL)),
                ('validated_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='validated_inventories', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Inventaire Mensuel',
                'verbose_name_plural': 'Inventaires Mensuels',
                'ordering': ['-month_year', '-created_at'],
                'unique_together': {('campus', 'month_year')},
            },
        ),
        migrations.CreateModel(
            name='MonthlyInventoryLine',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('theoretical_quantity', models.IntegerField(default=0)),
                ('counted_quantity', models.IntegerField(blank=True, null=True)),
                ('discrepancy', models.IntegerField(default=0)),
                ('notes', models.CharField(blank=True, max_length=255)),
                ('consumable_item', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='inventory_lines', to='patrimoine.consumableitem')),
                ('inventory', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='lines', to='patrimoine.monthlyinventory')),
            ],
            options={
                'ordering': ['consumable_item__name'],
                'unique_together': {('inventory', 'consumable_item')},
            },
        ),
    ]

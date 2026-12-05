from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('communications', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='messagelog',
            name='recipient_email',
            field=models.EmailField(blank=True, default='', max_length=254),
        ),
        migrations.AlterField(
            model_name='communicationcampaign',
            name='channel',
            field=models.CharField(
                choices=[
                    ('SMS', 'SMS'),
                    ('WHATSAPP', 'WhatsApp'),
                    ('EMAIL', 'Email / Mailing'),
                    ('BOTH', 'SMS & WhatsApp'),
                    ('ALL', 'SMS, WhatsApp & Email'),
                ],
                default='SMS',
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name='messagelog',
            name='channel',
            field=models.CharField(
                choices=[
                    ('SMS', 'SMS'),
                    ('WHATSAPP', 'WhatsApp'),
                    ('EMAIL', 'Email / Mailing'),
                ],
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name='messagelog',
            name='recipient_phone',
            field=models.CharField(blank=True, default='', max_length=30),
        ),
        migrations.AlterField(
            model_name='messagetemplate',
            name='channel',
            field=models.CharField(
                choices=[
                    ('SMS', 'SMS'),
                    ('WHATSAPP', 'WhatsApp'),
                    ('EMAIL', 'Email / Mailing'),
                    ('BOTH', 'SMS & WhatsApp'),
                    ('ALL', 'SMS, WhatsApp & Email'),
                ],
                default='SMS',
                max_length=20,
            ),
        ),
    ]

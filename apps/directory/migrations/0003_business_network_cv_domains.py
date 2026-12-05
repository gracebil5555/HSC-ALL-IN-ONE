from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('directory', '0002_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='businessprofile',
            name='cv_url',
            field=models.URLField(blank=True, help_text='Lien vers le CV ou portfolio.', null=True),
        ),
        migrations.AddField(
            model_name='businessprofile',
            name='domain',
            field=models.CharField(
                choices=[
                    ('ADMIN', 'Administratif & Gestion'),
                    ('DIGITAL', 'Numérique, IT & Tech'),
                    ('INDUSTRY', 'Industrie, BTP & Technique'),
                    ('COMMERCE', 'Commerce & Distribution'),
                    ('FINANCE', 'Finances, Comptabilité & Droit'),
                    ('HEALTH', 'Santé & Social'),
                    ('EDUCATION', 'Éducation & Formation'),
                    ('AGRO', 'Agriculture & Élevage'),
                    ('ART_MEDIA', 'Arts, Médias & Événementiel'),
                    ('OTHER', 'Autre domaine'),
                ],
                default='OTHER',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='businessprofile',
            name='experience_years',
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.AddField(
            model_name='businessprofile',
            name='legal_status',
            field=models.CharField(
                choices=[
                    ('FORMAL', 'Entreprise formelle (immatriculée)'),
                    ('INFORMAL', 'Activité informelle / En structuration'),
                    ('FREELANCE', 'Freelance / Indépendant'),
                    ('NOT_APPLICABLE', 'Non applicable (CV / Emploi)'),
                ],
                default='INFORMAL',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='businessprofile',
            name='profile_type',
            field=models.CharField(
                choices=[
                    ('ENTREPRENEUR', 'Entrepreneur / Entreprise'),
                    ('JOB_SEEKER', "Chercheur d'emploi (CV)"),
                    ('FREELANCE', 'Freelance / Indépendant'),
                ],
                default='ENTREPRENEUR',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='businessprofile',
            name='skills_summary',
            field=models.TextField(blank=True, help_text='Compétences clés, diplômes ou services proposés.'),
        ),
        migrations.AlterField(
            model_name='businessprofile',
            name='business_name',
            field=models.CharField(help_text="Nom de l'entreprise ou titre du poste / profil CV.", max_length=200),
        ),
        migrations.AlterField(
            model_name='businessprofile',
            name='category',
            field=models.CharField(
                choices=[
                    ('SERVICES', 'Services Professionnels'),
                    ('TRADE', 'Commerce et Vente'),
                    ('TECH', 'Informatique & Tech'),
                    ('HEALTH', 'Santé & Bien-être'),
                    ('ART', 'Arts & Créativité'),
                    ('OTHER', 'Autre'),
                ],
                default='SERVICES',
                max_length=20,
            ),
        ),
    ]

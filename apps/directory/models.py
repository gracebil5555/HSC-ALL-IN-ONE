from django.db import models
from apps.core.models import TenantBoundModel
from apps.members.models import Member


class BusinessProfile(TenantBoundModel):
    """
    Réseau d'Affaires, Entrepreneurs & Base CV Mondiale HSC :
    Répertorie aussi bien les entrepreneurs (formels/informels), freelances
    que les chercheurs d'emploi (CV) classés par domaine métier.
    """
    PROFILE_TYPE_CHOICES = [
        ('ENTREPRENEUR', 'Entrepreneur / Entreprise'),
        ('JOB_SEEKER', "Chercheur d'emploi (CV)"),
        ('FREELANCE', 'Freelance / Indépendant'),
    ]

    DOMAIN_CHOICES = [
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
    ]

    LEGAL_STATUS_CHOICES = [
        ('FORMAL', 'Entreprise formelle (immatriculée)'),
        ('INFORMAL', 'Activité informelle / En structuration'),
        ('FREELANCE', 'Freelance / Indépendant'),
        ('NOT_APPLICABLE', 'Non applicable (CV / Emploi)'),
    ]

    CATEGORY_CHOICES = [
        ('SERVICES', 'Services Professionnels'),
        ('TRADE', 'Commerce et Vente'),
        ('TECH', 'Informatique & Tech'),
        ('HEALTH', 'Santé & Bien-être'),
        ('ART', 'Arts & Créativité'),
        ('OTHER', 'Autre'),
    ]

    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='businesses')
    profile_type = models.CharField(
        max_length=20,
        choices=PROFILE_TYPE_CHOICES,
        default='ENTREPRENEUR',
    )
    domain = models.CharField(
        max_length=20,
        choices=DOMAIN_CHOICES,
        default='OTHER',
    )
    legal_status = models.CharField(
        max_length=20,
        choices=LEGAL_STATUS_CHOICES,
        default='INFORMAL',
    )
    business_name = models.CharField(
        max_length=200,
        help_text="Nom de l'entreprise ou titre du poste / profil CV.",
    )
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default='SERVICES')
    description = models.TextField()
    skills_summary = models.TextField(
        blank=True,
        help_text="Compétences clés, diplômes ou services proposés.",
    )
    experience_years = models.PositiveIntegerField(default=0)
    cv_url = models.URLField(blank=True, null=True, help_text="Lien vers le CV ou portfolio.")
    whatsapp_number = models.CharField(max_length=30)
    is_public = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def get_whatsapp_link(self):
        base_url = "https://wa.me/"
        clean_number = "".join(filter(str.isdigit, self.whatsapp_number))
        message = f"?text=Bonjour, je vous contacte depuis le Réseau d'Affaires HSC au sujet de {self.business_name}."
        return f"{base_url}{clean_number}{message}"

    def __str__(self):
        return f"{self.business_name} ({self.get_profile_type_display()} - {self.member})"

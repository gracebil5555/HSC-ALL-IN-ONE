from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from apps.users.permissions import RoleFilterMixin, IsAdminDeptOfCampus, AdjointCanPerformAction
from .models import BusinessProfile
from .serializers import BusinessProfileSerializer


class BusinessProfileViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    """
    Réseau d'Affaires & Base CV Mondiale HSC :
    Filtrable par profile_type (ENTREPRENEUR / JOB_SEEKER / FREELANCE),
    domain (ADMIN / DIGITAL / INDUSTRY...), legal_status (FORMAL / INFORMAL / FREELANCE) et recherche q.
    """
    queryset = BusinessProfile.objects.select_related("member", "campus").all().order_by('-created_at')
    serializer_class = BusinessProfileSerializer

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsAdminDeptOfCampus(), AdjointCanPerformAction()]
        return [IsAuthenticated()]

    def get_queryset(self):
        # Le réseau d'affaires mondial est consultable en lecture par tous les membres authentifiés
        if self.action in ("list", "retrieve") and self.request.query_params.get("scope") == "global":
            qs = self.queryset.filter(is_public=True)
        else:
            qs = super().get_queryset()

        profile_type = self.request.query_params.get("profile_type")
        if profile_type and profile_type != "ALL":
            qs = qs.filter(profile_type=profile_type)

        domain = self.request.query_params.get("domain")
        if domain and domain != "ALL":
            qs = qs.filter(domain=domain)

        legal_status = self.request.query_params.get("legal_status")
        if legal_status and legal_status != "ALL":
            qs = qs.filter(legal_status=legal_status)

        q = (self.request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(business_name__icontains=q)
                | Q(description__icontains=q)
                | Q(skills_summary__icontains=q)
                | Q(member__first_name__icontains=q)
                | Q(member__last_name__icontains=q)
            )
        return qs

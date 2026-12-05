from datetime import date as date_cls
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from apps.core.models import log_audit_event
from apps.users.permissions import (
    RoleFilterMixin,
    IsSuperSuperAdmin,
    IsSuperAdmin,
    IsAdjointOrAbove,
    AdjointCanPerformAction,
    _effective_role,
    _effective_campus_id,
    _effective_user,
    _get_user_department_codes,
)
from apps.assimilation.models import AssimilationProfile
from .models import (
    Brigade,
    Member,
    Attendance,
    PastoralAlert,
    EcclesialFunctionCatalog,
    MemberStatusCatalog,
    MemberTransferRequest,
)
from .serializers import (
    BrigadeSerializer,
    MemberSerializer,
    AttendanceSerializer,
    PastoralAlertSerializer,
    EcclesialFunctionCatalogSerializer,
    MemberStatusCatalogSerializer,
    MemberTransferRequestSerializer,
    FRONT_TO_STAGE,
    STAGE_TO_FRONT,
    STAGE_PROGRESS,
)

ISOLATED_NON_MEMBER_DEPTS = {"FINANCES", "PATRIMOINE"}
CAMPUS_WIDE_PASTORAL_DEPTS = {"ACCUEIL", "SECRETARIAT", "SOCIAL", "BRIGADE", "GDC"}


def _get_user_department_ids(user):
    eff_user = _effective_user(user)
    dept_ids = set()
    for target in {user, eff_user}:
        if not target:
            continue
        if hasattr(target, "administered_departments"):
            dept_ids.update(target.administered_departments.filter(is_active=True).values_list("id", flat=True))
        if hasattr(target, "deputy_departments"):
            dept_ids.update(target.deputy_departments.filter(is_active=True).values_list("id", flat=True))
    return dept_ids


class CanAccessMembersScope(BasePermission):
    """
    Section 20 : Empêche les ADMIN_DEPT rattachés exclusivement à FINANCES ou PATRIMOINE
    d'accéder aux membres, brigades, présences et alertes pastorales.
    """
    message = "Accès refusé : votre département (Finances / Patrimoine) n'a pas accès aux données des membres."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if _effective_role(user) == "ADMIN_DEPT":
            codes = _get_user_department_codes(user)
            if codes and codes.issubset(ISOLATED_NON_MEMBER_DEPTS):
                return False
        return True


class BrigadeViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    """
    Gestion des Brigades et GDC d'une Église (Sections 6, 11, 16).
    Strictement isolée par campus et réservée aux rôles pastoraux / accueil / brigades.
    """
    queryset = Brigade.objects.select_related("campus", "leader").all()
    serializer_class = BrigadeSerializer
    permission_classes = [IsAuthenticated, IsAdjointOrAbove, AdjointCanPerformAction, CanAccessMembersScope]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if _effective_role(user) == "ADMIN_DEPT":
            codes = _get_user_department_codes(user)
            if not codes.intersection(CAMPUS_WIDE_PASTORAL_DEPTS):
                return qs.none()
        return qs


class MemberViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    """
    Gestion des membres et du suivi pastoral (Sections 16, 20, 22, 25).
    - Strictement isolée par Église / campus.
    - Pour un Admin de Département (hors Accueil/Secrétariat/Social/Brigade), filtre
      automatiquement par ses départements administrés.
    """
    queryset = Member.objects.select_related(
        "campus", "brigade", "department", "assimilation_profile"
    ).all().order_by('-created_at')
    serializer_class = MemberSerializer
    permission_classes = [IsAuthenticated, IsAdjointOrAbove, AdjointCanPerformAction, CanAccessMembersScope]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if _effective_role(user) == "ADMIN_DEPT":
            codes = _get_user_department_codes(user)
            if not codes.intersection(CAMPUS_WIDE_PASTORAL_DEPTS):
                dept_ids = _get_user_department_ids(user)
                if not dept_ids:
                    return qs.none()
                qs = qs.filter(department_id__in=dept_ids)

        department_id = self.request.query_params.get("department_id")
        if department_id:
            qs = qs.filter(department_id=department_id)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if _effective_role(user) == "ADMIN_DEPT":
            codes = _get_user_department_codes(user)
            if not codes.intersection(CAMPUS_WIDE_PASTORAL_DEPTS):
                dept_ids = _get_user_department_ids(user)
                req_dept = serializer.validated_data.get("department")
                if req_dept and req_dept.id not in dept_ids:
                    raise PermissionDenied("Vous ne pouvez créer un membre que dans votre propre département.")
                if not req_dept and len(dept_ids) == 1:
                    serializer.validated_data["department_id"] = next(iter(dept_ids))
        super().perform_create(serializer)
        member = serializer.instance
        if member:
            AssimilationProfile.objects.get_or_create(
                member=member,
                defaults={"campus": member.campus, "current_stage": "CONTACT"},
            )
            from apps.communications.services import trigger_welcome_message_for_member
            trigger_welcome_message_for_member(member, created_by=user)

    @action(detail=True, methods=["patch", "post"], url_path="assimilation-stage")
    def assimilation_stage(self, request, pk=None):
        member = self.get_object()
        raw_stage = request.data.get("stage") or request.data.get("assimilation_stage") or request.data.get("current_stage")
        if not raw_stage:
            raise ValidationError({"stage": "Le paramètre 'stage' est requis."})
        valid_backend = {"CONTACT", "M1", "M2", "BAPTISM", "INTEGRATED"}
        backend_stage = FRONT_TO_STAGE.get(raw_stage, raw_stage if raw_stage in valid_backend else None)
        if not backend_stage:
            raise ValidationError({"stage": f"Étape d'assimilation invalide : {raw_stage}"})

        AssimilationProfile.objects.update_or_create(
            member=member,
            defaults={"current_stage": backend_stage, "campus": member.campus},
        )
        member.refresh_from_db()
        return Response(self.get_serializer(member).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["post"], url_path="assign-cellco")
    def assign_cellco(self, request):
        """
        POST /api/v1/members/list/assign-cellco/
        Permet à la Direction d'Église (Super Admin), la Supervision Mondiale ou l'Accueil
        de déléguer un ou plusieurs membres vers une Cellco / GDC du campus.
        Payload : {"member_ids": [1, 2, 3], "brigade_id": 5}
        """
        user = request.user
        eff_role = _effective_role(user)
        dept_codes = _get_user_department_codes(user)
        if eff_role not in ("SUPER_SUPER_ADMIN", "SUPER_ADMIN") and not dept_codes.intersection({"ACCUEIL", "SECRETARIAT", "BRIGADE", "GDC"}):
            raise PermissionDenied("Seule la Direction d'Église ou l'Accueil peut déléguer des membres vers une Cellco / GDC.")

        member_ids = request.data.get("member_ids") or []
        brigade_id = request.data.get("brigade_id")
        if not isinstance(member_ids, list) or not member_ids:
            raise ValidationError({"member_ids": "Sélectionnez au moins un membre à déléguer."})

        target_brigade = None
        if brigade_id is not None and str(brigade_id) != "":
            target_brigade = Brigade.objects.filter(pk=brigade_id, is_active=True).first()
            if not target_brigade:
                raise ValidationError({"brigade_id": "Cellco / GDC cible introuvable."})
            if eff_role != "SUPER_SUPER_ADMIN" and str(target_brigade.campus_id) != str(_effective_campus_id(user)):
                raise PermissionDenied("Cette Cellco / GDC n'appartient pas à votre campus.")

        qs = self.get_queryset().filter(id__in=member_ids)
        if target_brigade:
            qs = qs.filter(campus_id=target_brigade.campus_id)
        updated_count = qs.update(brigade=target_brigade)

        log_audit_event(
            actor=user,
            action="MEMBERS_DELEGATED_TO_CELLCO",
            target_model="Brigade",
            target_id=target_brigade.id if target_brigade else 0,
            campus=target_brigade.campus if target_brigade else user.campus,
            description=f"{updated_count} membre(s) délégué(s) vers {target_brigade.name if target_brigade else 'Aucune Cellco'}",
            metadata={"member_ids": member_ids, "brigade_id": brigade_id},
            request=request,
        )
        return Response(
            {
                "updated": updated_count,
                "brigade_id": target_brigade.id if target_brigade else None,
                "brigade_name": target_brigade.name if target_brigade else None,
                "detail": f"{updated_count} membre(s) délégué(s) avec succès.",
            },
            status=status.HTTP_200_OK,
        )


class AttendanceViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    queryset = Attendance.objects.select_related("campus", "member", "scanned_by").all().order_by('-date')
    serializer_class = AttendanceSerializer
    permission_classes = [IsAuthenticated, IsAdjointOrAbove, AdjointCanPerformAction, CanAccessMembersScope]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if _effective_role(user) == "ADMIN_DEPT":
            codes = _get_user_department_codes(user)
            if not codes.intersection(CAMPUS_WIDE_PASTORAL_DEPTS):
                dept_ids = _get_user_department_ids(user)
                return qs.filter(member__department_id__in=dept_ids) if dept_ids else qs.none()
        return qs


class PastoralAlertViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    queryset = PastoralAlert.objects.select_related("campus", "member", "assigned_pastor").all().order_by('-created_at')
    serializer_class = PastoralAlertSerializer
    permission_classes = [IsAuthenticated, IsAdjointOrAbove, AdjointCanPerformAction, CanAccessMembersScope]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if _effective_role(user) == "ADMIN_DEPT":
            codes = _get_user_department_codes(user)
            if not codes.intersection(CAMPUS_WIDE_PASTORAL_DEPTS):
                dept_ids = _get_user_department_ids(user)
                return qs.filter(member__department_id__in=dept_ids) if dept_ids else qs.none()
        return qs


class EcclesialFunctionCatalogViewSet(viewsets.ModelViewSet):
    """
    Catalogue configurable des fonctions ecclésiales (Sections 22, 25, 26).
    - Lecture pour tout utilisateur authentifié.
    - Écriture réservée au Super Super Admin.
    """
    queryset = EcclesialFunctionCatalog.objects.all()
    serializer_class = EcclesialFunctionCatalogSerializer

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperSuperAdmin()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        return qs


class MemberStatusCatalogViewSet(viewsets.ModelViewSet):
    """
    Catalogue configurable des statuts de membres (Sections 22, 25, 26).
    - Lecture pour tout utilisateur authentifié.
    - Écriture réservée au Super Super Admin.
    """
    queryset = MemberStatusCatalog.objects.all()
    serializer_class = MemberStatusCatalogSerializer

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperSuperAdmin()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        return qs


class MemberTransferRequestViewSet(viewsets.ModelViewSet):
    """
    Workflow de transfert inter-églises des membres (conservation de l'historique spirituel et d'assimilation).
    """
    queryset = MemberTransferRequest.objects.select_related(
        "member", "from_campus", "to_campus", "requested_by", "reviewed_by"
    ).all()
    serializer_class = MemberTransferRequestSerializer
    permission_classes = [IsAuthenticated, IsAdjointOrAbove, CanAccessMembersScope]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        eff_role = _effective_role(user)
        if eff_role != "SUPER_SUPER_ADMIN":
            campus_id = _effective_campus_id(user)
            if not campus_id:
                return qs.none()
            from django.db.models import Q
            qs = qs.filter(Q(from_campus_id=campus_id) | Q(to_campus_id=campus_id))
        return qs

    def perform_create(self, serializer):
        member = serializer.validated_data["member"]
        to_campus = serializer.validated_data["to_campus"]
        from_campus = member.campus
        if from_campus.id == to_campus.id:
            raise ValidationError({"to_campus": "Le campus de destination doit être différent du campus actuel."})
        user = self.request.user
        if _effective_role(user) != "SUPER_SUPER_ADMIN":
            actor_campus_id = _effective_campus_id(user)
            if str(from_campus.id) != str(actor_campus_id):
                raise PermissionDenied("Vous ne pouvez initier un transfert que pour un membre de votre propre Église.")
        req = serializer.save(from_campus=from_campus, requested_by=user, status="PENDING")
        log_audit_event(
            actor=user,
            action="MEMBER_TRANSFER_REQUESTED",
            target_model="MemberTransferRequest",
            target_id=req.id,
            campus=from_campus,
            description=f"Demande de transfert de {member} : {from_campus.name} -> {to_campus.name}",
            request=self.request,
        )

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        user = request.user
        eff_role = _effective_role(user)
        if eff_role not in ("SUPER_SUPER_ADMIN", "SUPER_ADMIN"):
            raise PermissionDenied("Seul un Super Admin d'Église ou le Super Super Admin peut approuver un transfert.")

        req = self.get_object()
        if req.status != "PENDING":
            return Response({"detail": "Seules les demandes en attente peuvent être approuvées."}, status=status.HTTP_400_BAD_REQUEST)

        if eff_role != "SUPER_SUPER_ADMIN":
            actor_campus_id = _effective_campus_id(user)
            if str(req.to_campus_id) != str(actor_campus_id) and str(req.from_campus_id) != str(actor_campus_id):
                raise PermissionDenied("Vous n'êtes pas autorisé à valider ce transfert.")

        with transaction.atomic():
            member = req.member
            member.campus = req.to_campus
            member.brigade = None
            member.department = None
            member.save(update_fields=["campus", "brigade", "department", "updated_at"])

            if req.preserve_assimilation and hasattr(member, "assimilation_profile"):
                profile = member.assimilation_profile
                profile.campus = req.to_campus
                profile.save(update_fields=["campus"])

            req.status = "APPROVED"
            req.reviewed_by = user
            req.reviewed_at = timezone.now()
            req.review_notes = request.data.get("review_notes", "")
            req.save(update_fields=["status", "reviewed_by", "reviewed_at", "review_notes"])

            log_audit_event(
                actor=user,
                action="MEMBER_TRANSFER_APPROVED",
                target_model="MemberTransferRequest",
                target_id=req.id,
                campus=req.to_campus,
                description=f"Transfert approuvé pour {member} : {req.from_campus.name} -> {req.to_campus.name}",
                request=request,
            )

        return Response(self.get_serializer(req).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        user = request.user
        if _effective_role(user) not in ("SUPER_SUPER_ADMIN", "SUPER_ADMIN"):
            raise PermissionDenied("Seul un Super Admin ou Super Super Admin peut rejeter un transfert.")
        req = self.get_object()
        if req.status != "PENDING":
            return Response({"detail": "Seules les demandes en attente peuvent être rejetées."}, status=status.HTTP_400_BAD_REQUEST)

        req.status = "REJECTED"
        req.reviewed_by = user
        req.reviewed_at = timezone.now()
        req.review_notes = request.data.get("review_notes", "")
        req.save(update_fields=["status", "reviewed_by", "reviewed_at", "review_notes"])

        log_audit_event(
            actor=user,
            action="MEMBER_TRANSFER_REJECTED",
            target_model="MemberTransferRequest",
            target_id=req.id,
            campus=req.from_campus,
            description=f"Transfert rejeté pour {req.member}",
            request=request,
        )
        return Response(self.get_serializer(req).data)


# =============================================================================
# ENDPOINTS DÉDIÉS AUX 2 APPLICATIONS MOBILES (APP BRIGADE & APP MEMBRE)
# =============================================================================

def _get_accessible_brigades(user):
    eff_role = _effective_role(user)
    if eff_role == "SUPER_SUPER_ADMIN":
        return Brigade.objects.select_related("campus", "leader").filter(is_active=True)

    campus_id = _effective_campus_id(user)
    if not campus_id:
        return Brigade.objects.none()

    if eff_role == "SUPER_ADMIN":
        return Brigade.objects.select_related("campus", "leader").filter(
            campus_id=campus_id, is_active=True
        )

    dept_codes = _get_user_department_codes(user)
    if eff_role == "ADMIN_DEPT" and dept_codes.intersection({"BRIGADE", "GDC"}):
        return Brigade.objects.select_related("campus", "leader").filter(
            campus_id=campus_id, is_active=True
        )

    return Brigade.objects.select_related("campus", "leader").filter(
        campus_id=campus_id, leader=user, is_active=True
    )


def _resolve_member_for_user(user):
    member = getattr(user, "member_profile", None)
    if member:
        return member

    qs = Member.objects.select_related("campus", "brigade", "department", "assimilation_profile")
    if user.campus_id:
        qs = qs.filter(campus_id=user.campus_id)

    match = None
    if user.email:
        match = qs.filter(user__isnull=True, email__iexact=user.email).first()
    if not match and user.phone:
        match = qs.filter(user__isnull=True, phone=user.phone).first()
    if match:
        match.user = user
        match.save(update_fields=["user", "updated_at"])
    return match


class BrigadeMobileOverviewView(APIView):
    """GET /api/v1/mobile/brigade/overview/ — Vue terrain Chef de Brigade / GDC."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        brigades = list(_get_accessible_brigades(request.user))
        if not brigades:
            return Response(
                {
                    "brigades": [],
                    "members": [],
                    "alerts": [],
                    "detail": "Aucune brigade active n'est rattachée à ce compte.",
                },
                status=status.HTTP_200_OK,
            )

        brigade_ids = [b.id for b in brigades]
        selected_brigade_id = request.query_params.get("brigade_id")
        if selected_brigade_id and str(selected_brigade_id).isdigit():
            target_id = int(selected_brigade_id)
            if target_id in brigade_ids:
                brigade_ids = [target_id]

        target_date_str = request.query_params.get("date") or timezone.now().date().isoformat()
        event_type = request.query_params.get("event_type") or "Culte Dominical"

        members_qs = Member.objects.select_related(
            "campus", "brigade", "department", "assimilation_profile"
        ).filter(brigade_id__in=brigade_ids).order_by("last_name", "first_name")

        member_ids = list(members_qs.values_list("id", flat=True))
        attendance_map = {
            a.member_id: a.is_present
            for a in Attendance.objects.filter(
                member_id__in=member_ids,
                date=target_date_str,
                event_type=event_type,
            )
        }

        members_data = []
        for m in members_qs:
            item = MemberSerializer(m).data
            item["attendance_status"] = attendance_map.get(m.id, None)
            members_data.append(item)

        alerts_qs = PastoralAlert.objects.select_related("member", "assigned_pastor").filter(
            member_id__in=member_ids
        ).exclude(status="RESOLVED").order_by("-created_at")[:25]

        return Response(
            {
                "date": target_date_str,
                "event_type": event_type,
                "brigades": BrigadeSerializer(brigades, many=True).data,
                "members": members_data,
                "alerts": PastoralAlertSerializer(alerts_qs, many=True).data,
            }
        )


class BrigadeBulkAttendanceView(APIView):
    """POST /api/v1/mobile/brigade/bulk-attendance/ — Pointage en lot idempotent (offline-ready)."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        brigades = list(_get_accessible_brigades(request.user))
        if not brigades:
            return Response(
                {"detail": "Accès refusé : aucune brigade assignée à votre compte."},
                status=status.HTTP_403_FORBIDDEN,
            )

        brigade_ids = {b.id for b in brigades}
        records = request.data.get("records")
        if not isinstance(records, list) or not records:
            return Response(
                {"detail": "La liste 'records' est requise et ne peut pas être vide."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_date = request.data.get("date")
        try:
            target_date = date_cls.fromisoformat(raw_date) if raw_date else timezone.now().date()
        except ValueError:
            return Response(
                {"detail": "Format de date invalide (attendu : YYYY-MM-DD)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        event_type = (request.data.get("event_type") or "Culte Dominical").strip()[:100]
        member_ids = [r.get("member_id") for r in records if r.get("member_id")]
        allowed_members = {
            m.id: m
            for m in Member.objects.filter(id__in=member_ids, brigade_id__in=brigade_ids)
        }

        created_count = 0
        updated_count = 0
        skipped_ids = []

        with transaction.atomic():
            for rec in records:
                m_id = rec.get("member_id")
                member = allowed_members.get(m_id)
                if not member:
                    skipped_ids.append(m_id)
                    continue
                is_present = bool(rec.get("is_present", True))
                _, created = Attendance.objects.update_or_create(
                    campus_id=member.campus_id,
                    member=member,
                    date=target_date,
                    event_type=event_type,
                    defaults={
                        "is_present": is_present,
                        "scanned_by": request.user,
                    },
                )
                if created:
                    created_count += 1
                else:
                    updated_count += 1

        return Response(
            {
                "date": target_date.isoformat(),
                "event_type": event_type,
                "created": created_count,
                "updated": updated_count,
                "skipped_member_ids": skipped_ids,
            },
            status=status.HTTP_200_OK,
        )


class BrigadeQuickAlertView(APIView):
    """POST /api/v1/mobile/brigade/alerts/ — Signalement rapide d'une urgence pastorale."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        brigades = list(_get_accessible_brigades(request.user))
        brigade_ids = {b.id for b in brigades}
        member_id = request.data.get("member_id")
        title = (request.data.get("title") or "").strip()
        description = (request.data.get("description") or "").strip()

        if not member_id or not title:
            return Response(
                {"detail": "Les champs 'member_id' et 'title' sont requis."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        member = Member.objects.filter(pk=member_id, brigade_id__in=brigade_ids).first()
        if not member:
            return Response(
                {"detail": "Membre introuvable dans vos brigades autorisées."},
                status=status.HTTP_404_NOT_FOUND,
            )

        has_voice = bool(request.data.get("has_voice_note"))
        full_desc = description or title
        if has_voice:
            full_desc = f"[Mémo vocal joint] {full_desc}"

        # Routage strict vers le Pasteur Principal (Super Admin) de l'extension du membre
        campus_pastor = member.campus.lead_pastor if member.campus else None
        alert = PastoralAlert.objects.create(
            campus_id=member.campus_id,
            member=member,
            title=title[:200],
            description=full_desc,
            assigned_pastor=campus_pastor,
            status="OPEN",
        )
        log_audit_event(
            actor=request.user,
            action="CELLCO_ALERT_CREATED",
            target_model="PastoralAlert",
            target_id=alert.id,
            campus=member.campus,
            description=f"Alerte Cellco signalée pour {member} ({member.campus.name}) : {title}",
            request=request,
        )
        return Response(PastoralAlertSerializer(alert).data, status=status.HTTP_201_CREATED)


class MemberSelfProfileView(APIView):
    """GET / PATCH /api/v1/mobile/member/me/ — Profil personnel, QR code, assimilation et présences."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.assimilation.models import BaptismInterview

        user = request.user
        member = _resolve_member_for_user(user)
        if not member:
            return Response(
                {
                    "linked": False,
                    "user": {
                        "id": user.id,
                        "first_name": user.first_name,
                        "last_name": user.last_name,
                        "email": user.email,
                        "phone": user.phone,
                        "campus_name": user.campus.name if user.campus else None,
                    },
                    "detail": "Aucune fiche membre n'est encore reliée à votre compte. Contactez le secrétariat de votre campus.",
                },
                status=status.HTTP_200_OK,
            )

        if not member.qr_code:
            member.save()

        profile, _ = AssimilationProfile.objects.get_or_create(
            member=member,
            defaults={"campus": member.campus, "current_stage": "CONTACT"},
        )
        recent_attendances = list(
            Attendance.objects.filter(member=member)
            .order_by("-date")[:10]
            .values("id", "date", "event_type", "is_present")
        )
        latest_interview = (
            BaptismInterview.objects.filter(member=member)
            .order_by("-interview_date")
            .values("status", "interview_date", "scheduled_baptism_date")
            .first()
        )

        # Annonces, programmes & newsletters publiés par l'église du membre
        from apps.communications.models import CommunicationCampaign
        raw_campaigns = (
            CommunicationCampaign.objects.select_related("template")
            .filter(campus_id=member.campus_id)
            .order_by("-created_at")[:12]
        )
        announcements = [
            {
                "id": c.id,
                "title": c.title,
                "channel": c.channel,
                "body": c.custom_body or (c.template.body if c.template else ""),
                "status": c.status,
                "created_at": c.created_at,
            }
            for c in raw_campaigns
        ]

        return Response(
            {
                "linked": True,
                "member": {
                    "id": member.id,
                    "first_name": member.first_name,
                    "last_name": member.last_name,
                    "phone": member.phone,
                    "email": member.email,
                    "address": member.address,
                    "status": member.status,
                    "ecclesial_function": member.ecclesial_function,
                    "sms_opt_in": member.sms_opt_in,
                    "whatsapp_opt_in": member.whatsapp_opt_in,
                    "qr_code": str(member.qr_code),
                    "campus_name": member.campus.name if member.campus else None,
                    "brigade_name": member.brigade.name if member.brigade else None,
                    "brigade_leader": (
                        member.brigade.leader.get_full_name()
                        if member.brigade and member.brigade.leader
                        else None
                    ),
                    "department_name": member.department.name if member.department else None,
                },
                "assimilation": {
                    "stage_code": profile.current_stage,
                    "stage_label": STAGE_TO_FRONT.get(profile.current_stage, "ACCUEIL"),
                    "progress": STAGE_PROGRESS.get(profile.current_stage, "1/5"),
                    "started_at": profile.started_at,
                    "baptism_interview": latest_interview,
                },
                "recent_attendances": recent_attendances,
                "announcements": announcements,
            }
        )

    def patch(self, request):
        member = _resolve_member_for_user(request.user)
        if not member:
            return Response(
                {"detail": "Aucune fiche membre n'est reliée à ce compte."},
                status=status.HTTP_404_NOT_FOUND,
            )

        allowed = ("phone", "email", "address", "sms_opt_in", "whatsapp_opt_in")
        updated = []
        for field in allowed:
            if field in request.data:
                setattr(member, field, request.data.get(field))
                updated.append(field)
        if updated:
            member.save(update_fields=updated + ["updated_at"])
        return self.get(request)


class CellcoMemberCreateView(APIView):
    """
    POST /api/v1/mobile/brigade/members/
    Permet à un responsable Cellco / GDC d'enregistrer directement un nouveau membre
    avec son statut de baptême et son avancement dans les modules d'assimilation.
    Signale automatiquement le service d'Accueil si un suivi d'assimilation est requis.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from apps.assimilation.models import BaptismInterview

        brigades = list(_get_accessible_brigades(request.user))
        if not brigades:
            return Response(
                {"detail": "Aucune Cellco / GDC active n'est rattachée à votre compte."},
                status=status.HTTP_403_FORBIDDEN,
            )

        brigade_id = request.data.get("brigade_id")
        target_brigade = None
        if brigade_id and str(brigade_id).isdigit():
            target_brigade = next((b for b in brigades if b.id == int(brigade_id)), None)
        if not target_brigade:
            target_brigade = brigades[0]

        first_name = (request.data.get("first_name") or "").strip()
        last_name = (request.data.get("last_name") or "").strip()
        phone = (request.data.get("phone") or "").strip()
        address = (request.data.get("address") or "").strip()
        member_status = (request.data.get("status") or "NOUVEAU").upper()
        if member_status not in ("NOUVEAU", "ACTIF"):
            member_status = "NOUVEAU"

        is_baptized = bool(request.data.get("is_baptized", False))
        raw_stage = (request.data.get("assimilation_stage") or "CONTACT").upper()
        valid_stages = {"CONTACT", "M1", "M2", "BAPTISM", "INTEGRATED"}
        backend_stage = FRONT_TO_STAGE.get(raw_stage, raw_stage if raw_stage in valid_stages else "CONTACT")

        if not first_name or not last_name:
            return Response(
                {"detail": "Le prénom et le nom sont obligatoires."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            member = Member.objects.create(
                campus_id=target_brigade.campus_id,
                brigade=target_brigade,
                first_name=first_name,
                last_name=last_name,
                phone=phone,
                address=address,
                status=member_status,
            )
            AssimilationProfile.objects.update_or_create(
                member=member,
                defaults={"campus_id": target_brigade.campus_id, "current_stage": backend_stage},
            )
            if is_baptized:
                BaptismInterview.objects.create(
                    campus_id=target_brigade.campus_id,
                    member=member,
                    interview_date=timezone.now(),
                    status="APPROVED",
                    notes="Déclaré déjà baptisé lors de l'enregistrement Cellco / GDC.",
                )

            # Signalement automatique au service d'Accueil si le parcours n'est pas terminé
            needs_accueil_followup = backend_stage != "INTEGRATED" or member_status == "NOUVEAU"
            if needs_accueil_followup:
                stage_label = STAGE_TO_FRONT.get(backend_stage, backend_stage)
                baptism_txt = "Déjà baptisé" if is_baptized else "Non baptisé"
                PastoralAlert.objects.create(
                    campus_id=target_brigade.campus_id,
                    member=member,
                    title=f"[Suivi Accueil / Assimilation] {first_name} {last_name}",
                    description=(
                        f"Enregistré via Cellco/GDC ({target_brigade.name}). "
                        f"Étape déclarée : {stage_label} • {baptism_txt}. "
                        f"À prendre en charge par le service d'Accueil pour la suite des modules."
                    ),
                    assigned_pastor=target_brigade.campus.lead_pastor if target_brigade.campus else None,
                    status="OPEN",
                )

            log_audit_event(
                actor=request.user,
                action="CELLCO_MEMBER_REGISTERED",
                target_model="Member",
                target_id=member.id,
                campus=target_brigade.campus,
                description=f"Nouveau membre {member} enregistré via Cellco/GDC {target_brigade.name} (étape {backend_stage})",
                request=request,
            )

        data = MemberSerializer(member).data
        data["accueil_notified"] = needs_accueil_followup
        return Response(data, status=status.HTTP_201_CREATED)


class MemberDirectoryView(APIView):
    """GET /api/v1/mobile/member/directory/ — Réseau d'Affaires, Entrepreneurs & Base CV HSC."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.directory.models import BusinessProfile

        qs = BusinessProfile.objects.select_related("member", "campus").filter(is_public=True)
        profile_type = request.query_params.get("profile_type")
        if profile_type and profile_type != "ALL":
            qs = qs.filter(profile_type=profile_type)
        domain = request.query_params.get("domain")
        if domain and domain != "ALL":
            qs = qs.filter(domain=domain)
        legal_status = request.query_params.get("legal_status")
        if legal_status and legal_status != "ALL":
            qs = qs.filter(legal_status=legal_status)
        category = request.query_params.get("category")
        if category and category != "ALL":
            qs = qs.filter(category=category)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(business_name__icontains=q)
                | Q(description__icontains=q)
                | Q(skills_summary__icontains=q)
                | Q(member__first_name__icontains=q)
                | Q(member__last_name__icontains=q)
            )

        data = [
            {
                "id": b.id,
                "business_name": b.business_name,
                "profile_type": b.profile_type,
                "profile_type_display": b.get_profile_type_display(),
                "domain": b.domain,
                "domain_display": b.get_domain_display(),
                "legal_status": b.legal_status,
                "legal_status_display": b.get_legal_status_display(),
                "category": b.category,
                "category_display": b.get_category_display(),
                "description": b.description,
                "skills_summary": b.skills_summary,
                "experience_years": b.experience_years,
                "cv_url": b.cv_url,
                "whatsapp_number": b.whatsapp_number,
                "whatsapp_link": b.get_whatsapp_link(),
                "owner_name": f"{b.member.first_name} {b.member.last_name}".strip(),
                "campus_name": b.campus.name if b.campus else None,
            }
            for b in qs.order_by("business_name")[:100]
        ]
        return Response({"count": len(data), "results": data})


class MemberSupportRequestView(APIView):
    """POST /api/v1/mobile/member/support-request/ — Demande de prière ou besoin pastoral."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        member = _resolve_member_for_user(request.user)
        if not member:
            return Response(
                {"detail": "Aucune fiche membre n'est reliée à votre compte."},
                status=status.HTTP_404_NOT_FOUND,
            )
        title = (request.data.get("title") or "").strip()
        description = (request.data.get("description") or "").strip()
        if not title:
            return Response(
                {"detail": "Le sujet ('title') de votre demande est requis."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        recipient = (request.data.get("recipient") or "CELLCO").upper()
        has_voice = bool(request.data.get("has_voice_note"))
        recipient_label = (
            f"Cellco ({member.brigade.name})"
            if recipient == "CELLCO" and member.brigade
            else "Secrétariat de l'Église"
        )
        assigned_target = (
            member.brigade.leader
            if recipient == "CELLCO" and member.brigade and member.brigade.leader
            else (member.campus.lead_pastor if member.campus else None)
        )
        prefix = f"[Destinataire : {recipient_label}]"
        if has_voice:
            prefix += " [Mémo vocal]"
        alert = PastoralAlert.objects.create(
            campus_id=member.campus_id,
            member=member,
            title=title[:200],
            description=f"{prefix} {description or title}",
            assigned_pastor=assigned_target,
            status="OPEN",
        )
        return Response(
            {
                "id": alert.id,
                "status": alert.status,
                "detail": f"Votre message a bien été transmis à : {recipient_label}.",
            },
            status=status.HTTP_201_CREATED,
        )


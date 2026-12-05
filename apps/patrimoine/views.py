from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone
from apps.core.models import log_audit_event
from apps.users.permissions import (
    RoleFilterMixin,
    IsAdminDeptOfCampus,
    AdjointCanPerformAction,
    _effective_role,
    _effective_campus_id,
)
from .models import (
    Asset,
    AssetMovement,
    ConsumableItem,
    StockMovement,
    MonthlyInventory,
    MonthlyInventoryLine,
)
from .serializers import (
    AssetSerializer,
    AssetMovementSerializer,
    ConsumableItemSerializer,
    StockMovementSerializer,
    MonthlyInventorySerializer,
)


class AssetViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    """
    Registre des actifs & amortissements (Section 13 & 20) :
    - Isolé par Église / campus.
    - Réservé au Super Admin (ou Super Super Admin) et à l'Admin Patrimoine (+ leurs adjoints).
    """
    queryset = Asset.objects.select_related(
        "campus", "assigned_to", "department"
    ).prefetch_related("movements", "movements__responsible").all().order_by('-created_at')
    serializer_class = AssetSerializer
    permission_classes = [IsAuthenticated, IsAdminDeptOfCampus, AdjointCanPerformAction]
    allowed_department_codes = ["PATRIMOINE"]


class AssetMovementViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    """
    Historique des mouvements, affectations, maintenances et contrôles périodiques des actifs (Section 13).
    """
    queryset = AssetMovement.objects.select_related(
        "campus", "asset", "responsible"
    ).all().order_by('-movement_date', '-created_at')
    serializer_class = AssetMovementSerializer
    permission_classes = [IsAuthenticated, IsAdminDeptOfCampus, AdjointCanPerformAction]
    allowed_department_codes = ["PATRIMOINE"]

    def get_queryset(self):
        qs = super().get_queryset()
        asset_id = self.request.query_params.get("asset_id")
        if asset_id:
            qs = qs.filter(asset_id=asset_id)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        asset = serializer.validated_data.get("asset")
        if _effective_role(user) != "SUPER_SUPER_ADMIN":
            effective_campus_id = _effective_campus_id(user)
            if not asset or str(asset.campus_id) != str(effective_campus_id):
                raise PermissionDenied("Action refusée : cet actif n'appartient pas à votre campus.")

        with transaction.atomic():
            responsible = serializer.validated_data.get("responsible") or (
                user if user.is_authenticated else None
            )
            movement = serializer.save(
                campus_id=asset.campus_id,
                responsible=responsible,
            )
            update_fields = []
            if movement.observed_condition and asset.condition != movement.observed_condition:
                asset.condition = movement.observed_condition
                update_fields.append("condition")
            if movement.to_location and asset.location != movement.to_location:
                asset.location = movement.to_location
                update_fields.append("location")
            if update_fields:
                asset.save(update_fields=update_fields + ["updated_at"])


class ConsumableItemViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    queryset = ConsumableItem.objects.select_related("campus").all().order_by('name')
    serializer_class = ConsumableItemSerializer
    permission_classes = [IsAuthenticated, IsAdminDeptOfCampus, AdjointCanPerformAction]
    allowed_department_codes = ["PATRIMOINE"]


class StockMovementViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    queryset = StockMovement.objects.select_related("campus", "item", "performed_by").all().order_by('-created_at')
    serializer_class = StockMovementSerializer
    permission_classes = [IsAuthenticated, IsAdminDeptOfCampus, AdjointCanPerformAction]
    allowed_department_codes = ["PATRIMOINE"]

    def create(self, request, *args, **kwargs):
        data = request.data.copy() if hasattr(request.data, "copy") else dict(request.data)
        user = request.user
        if _effective_role(user) != "SUPER_SUPER_ADMIN":
            campus_id = _effective_campus_id(user)
            if campus_id:
                data["campus"] = campus_id

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)

        item = serializer.validated_data.get("item")
        if _effective_role(user) != "SUPER_SUPER_ADMIN":
            effective_campus_id = _effective_campus_id(user)
            if not item or str(item.campus_id) != str(effective_campus_id):
                raise PermissionDenied("Action refusée : cet article consommable n'appartient pas à votre campus.")

        with transaction.atomic():
            movement = serializer.save(
                performed_by=user if user.is_authenticated else None,
                campus_id=item.campus_id,
            )

            item = movement.item
            qty = abs(movement.quantity)

            if movement.movement_type == 'IN':
                item.quantity_in_stock += qty
            elif movement.movement_type == 'OUT':
                item.quantity_in_stock = max(0, item.quantity_in_stock - qty)
            elif movement.movement_type == 'ADJUST':
                item.quantity_in_stock = max(0, item.quantity_in_stock + movement.quantity)

            item.save()

        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)


class MonthlyInventoryViewSet(RoleFilterMixin, viewsets.ModelViewSet):
    """
    Clôture d'Inventaire Mensuel (Section 7 & 8 du Dossier d'Architecture HSC) :
    - Création : génère automatiquement les lignes depuis les consommables du campus.
    - submit   : enregistre le comptage physique et calcule les écarts.
    - validate : validation pastorale (Super Admin / Super Super Admin) avec ajustement optionnel.
    """
    queryset = MonthlyInventory.objects.select_related(
        "campus", "conducted_by", "validated_by"
    ).prefetch_related("lines", "lines__consumable_item").all()
    serializer_class = MonthlyInventorySerializer
    permission_classes = [IsAuthenticated, IsAdminDeptOfCampus, AdjointCanPerformAction]
    allowed_department_codes = ["PATRIMOINE"]

    def perform_create(self, serializer):
        user = self.request.user
        with transaction.atomic():
            if _effective_role(user) != "SUPER_SUPER_ADMIN":
                campus_id = _effective_campus_id(user)
                inventory = serializer.save(campus_id=campus_id, conducted_by=user)
            else:
                inventory = serializer.save(conducted_by=user)
            consumables = ConsumableItem.objects.filter(campus_id=inventory.campus_id).order_by("name")
            MonthlyInventoryLine.objects.bulk_create([
                MonthlyInventoryLine(
                    inventory=inventory,
                    consumable_item=item,
                    theoretical_quantity=item.quantity_in_stock,
                )
                for item in consumables
            ])

    @action(detail=True, methods=["post"], url_path="submit")
    def submit(self, request, pk=None):
        inventory = self.get_object()
        if inventory.status == "VALIDATED_PASTOR":
            return Response(
                {"detail": "Cet inventaire est déjà validé et clôturé par le Pasteur."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        items_payload = request.data.get("lines") or request.data.get("items") or []
        with transaction.atomic():
            for entry in items_payload:
                line_id = entry.get("id")
                item_id = entry.get("consumable_item")
                counted = entry.get("counted_quantity")
                if counted is None:
                    continue
                line = None
                if line_id:
                    line = inventory.lines.filter(pk=line_id).first()
                elif item_id:
                    line = inventory.lines.filter(consumable_item_id=item_id).first()
                if line:
                    line.counted_quantity = max(0, int(counted))
                    if "notes" in entry:
                        line.notes = entry.get("notes") or ""
                    line.save()
            inventory.status = "SUBMITTED"
            if "notes" in request.data:
                inventory.notes = request.data.get("notes") or ""
            inventory.save(update_fields=["status", "notes", "updated_at"])
        return Response(self.get_serializer(inventory).data)

    @action(detail=True, methods=["post"], url_path="validate")
    def validate_inventory(self, request, pk=None):
        user = request.user
        if _effective_role(user) not in ("SUPER_SUPER_ADMIN", "SUPER_ADMIN"):
            raise PermissionDenied("Seul le Pasteur (Super Admin) ou le Super Super Admin peut valider un inventaire mensuel.")
        inventory = self.get_object()
        if inventory.status == "VALIDATED_PASTOR":
            return Response({"detail": "Inventaire déjà validé."}, status=status.HTTP_400_BAD_REQUEST)
        apply_adjustments = bool(request.data.get("apply_adjustments", True))
        with transaction.atomic():
            if apply_adjustments:
                for line in inventory.lines.select_related("consumable_item").all():
                    if line.counted_quantity is not None and line.discrepancy != 0:
                        StockMovement.objects.create(
                            campus_id=inventory.campus_id,
                            item=line.consumable_item,
                            movement_type="ADJUST",
                            quantity=line.discrepancy,
                            reason=f"Rapprochement inventaire mensuel {inventory.month_year}",
                            performed_by=user,
                        )
                        line.consumable_item.quantity_in_stock = max(0, line.counted_quantity)
                        line.consumable_item.save(update_fields=["quantity_in_stock", "updated_at"])
            inventory.status = "VALIDATED_PASTOR"
            inventory.validated_by = user
            inventory.validated_at = timezone.now()
            inventory.save(update_fields=["status", "validated_by", "validated_at", "updated_at"])
            log_audit_event(
                actor=user,
                action="MONTHLY_INVENTORY_VALIDATED",
                target_model="MonthlyInventory",
                target_id=inventory.id,
                campus=inventory.campus,
                description=f"Validation de l'inventaire mensuel {inventory.month_year}",
                request=request,
            )
        return Response(self.get_serializer(inventory).data)

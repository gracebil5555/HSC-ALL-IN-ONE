from rest_framework import serializers
from .models import BusinessProfile


class BusinessProfileSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source='member.__str__', read_only=True)
    campus_name = serializers.CharField(source='campus.name', read_only=True)
    whatsapp_link = serializers.CharField(source='get_whatsapp_link', read_only=True)
    profile_type_display = serializers.CharField(source='get_profile_type_display', read_only=True)
    domain_display = serializers.CharField(source='get_domain_display', read_only=True)
    legal_status_display = serializers.CharField(source='get_legal_status_display', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = BusinessProfile
        fields = '__all__'

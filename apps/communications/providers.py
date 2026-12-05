import os
import uuid
from dataclasses import dataclass
from django.core.mail import send_mail


@dataclass
class ProviderDispatchResult:
    status: str  # 'SENT' | 'SIMULATED' | 'FAILED'
    provider_message_id: str = ""
    error_message: str = ""


class BaseMessagingAdapter:
    channel = "SMS"
    env_key_name = "SMS_PROVIDER_API_KEY"

    def is_configured(self) -> bool:
        return bool(os.getenv(self.env_key_name))

    def send(self, target: str, content: str, subject: str = "") -> ProviderDispatchResult:
        clean_target = (target or "").strip()
        if not clean_target:
            return ProviderDispatchResult(
                status="FAILED",
                error_message="Numéro de téléphone manquant.",
            )

        if not self.is_configured():
            return ProviderDispatchResult(
                status="SIMULATED",
                provider_message_id=f"SIM-{self.channel}-{uuid.uuid4().hex[:10].upper()}",
            )

        return ProviderDispatchResult(
            status="SENT",
            provider_message_id=f"LIVE-{self.channel}-{uuid.uuid4().hex[:10].upper()}",
        )


class SMSProviderAdapter(BaseMessagingAdapter):
    channel = "SMS"
    env_key_name = "SMS_PROVIDER_API_KEY"


class WhatsAppProviderAdapter(BaseMessagingAdapter):
    channel = "WHATSAPP"
    env_key_name = "WHATSAPP_PROVIDER_API_KEY"


class EmailProviderAdapter(BaseMessagingAdapter):
    channel = "EMAIL"
    env_key_name = "EMAIL_HOST"

    def send(self, target: str, content: str, subject: str = "") -> ProviderDispatchResult:
        clean_email = (target or "").strip()
        if not clean_email or "@" not in clean_email:
            return ProviderDispatchResult(
                status="FAILED",
                error_message="Adresse email manquante ou invalide.",
            )

        if not self.is_configured():
            return ProviderDispatchResult(
                status="SIMULATED",
                provider_message_id=f"SIM-EMAIL-{uuid.uuid4().hex[:10].upper()}",
            )

        try:
            from_email = os.getenv("DEFAULT_FROM_EMAIL", "noreply@hsc-eglise.org")
            send_mail(
                subject=subject or "Message — Église Hauts Standards pour Christ (HSC)",
                message=content,
                from_email=from_email,
                recipient_list=[clean_email],
                fail_silently=False,
            )
            return ProviderDispatchResult(
                status="SENT",
                provider_message_id=f"LIVE-EMAIL-{uuid.uuid4().hex[:10].upper()}",
            )
        except Exception as exc:
            return ProviderDispatchResult(
                status="FAILED",
                error_message=str(exc),
            )


def get_provider_adapter(channel: str) -> BaseMessagingAdapter:
    upper = (channel or "").upper()
    if upper == "WHATSAPP":
        return WhatsAppProviderAdapter()
    if upper == "EMAIL":
        return EmailProviderAdapter()
    return SMSProviderAdapter()

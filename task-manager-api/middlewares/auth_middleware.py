"""Middleware de geração e verificação de tokens autenticados e autorização no Task Manager API."""

from functools import wraps
import hashlib
import hmac
import logging
from typing import Any, Callable, Dict, Optional
from flask import current_app, g, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from database import db
from models.user import User

logger = logging.getLogger(__name__)


def _get_serializer() -> URLSafeTimedSerializer:
    """Retorna serializador assinado com SECRET_KEY da aplicação ativa."""
    secret = current_app.config["SECRET_KEY"]
    return URLSafeTimedSerializer(secret, salt="task-manager-auth-salt")


def _password_fingerprint(password_hash: str) -> str:
    """Calcula assinatura resumida do hash de senha para invalidar tokens após troca de senha."""
    return hashlib.sha256((password_hash or "").encode("utf-8")).hexdigest()[:16]


def generate_auth_token(user_dict: Dict[str, Any], password_hash: str = "") -> str:
    """Gera token assinado criptograficamente para o usuário autenticado."""
    serializer = _get_serializer()
    payload = {
        "id": user_dict.get("id"),
        "email": user_dict.get("email"),
        "role": user_dict.get("role", "user"),
        "pwd_fp": _password_fingerprint(password_hash),
    }
    return serializer.dumps(payload)


def verify_auth_token(token: str, max_age: int = 86400) -> Optional[Dict[str, Any]]:
    """Valida a assinatura e validade temporal de um token recebido."""
    serializer = _get_serializer()
    try:
        return serializer.loads(token, max_age=max_age)
    except (SignatureExpired, BadSignature) as exc:
        logger.debug("Token inválido ou expirado: %s", exc)
        return None


def require_self_or_admin(func: Callable[..., Any]) -> Callable[..., Any]:
    """Protege rotas de conta exigindo token Bearer válido do próprio usuário ou de um administrador."""

    @wraps(func)
    def decorated(*args: Any, **kwargs: Any) -> Any:
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Token de autenticação não fornecido"}), 401

        token = auth_header.split(" ", 1)[1].strip()
        user_data = verify_auth_token(token)
        if not user_data:
            return jsonify({"error": "Token inválido ou expirado"}), 401

        user_id_from_token = user_data.get("id")
        db_user = (
            db.session.get(User, user_id_from_token)
            if user_id_from_token is not None
            else None
        )
        if not db_user:
            return jsonify({"error": "Token inválido ou usuário inexistente"}), 401

        if not db_user.active:
            return jsonify({"error": "Usuário inativo"}), 403

        if not hmac.compare_digest(
            str(user_data.get("pwd_fp", "")), _password_fingerprint(db_user.password)
        ):
            return (
                jsonify({"error": "Token revogado após alteração de credenciais"}),
                401,
            )

        target_user_id = kwargs.get("user_id")
        if db_user.role != "admin" and db_user.id != target_user_id:
            return (
                jsonify(
                    {
                        "error": "Acesso negado: requer permissão do próprio usuário ou de um administrador"
                    }
                ),
                403,
            )

        g.current_user = db_user
        return func(*args, **kwargs)

    return decorated

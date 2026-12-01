"""Rotas e Blueprint para Relatórios."""

from flask import Blueprint
from src.controllers import relatorio_controller
from src.middlewares.auth_middleware import require_admin_auth

relatorio_bp = Blueprint("relatorios", __name__)

relatorio_bp.add_url_rule(
    "/relatorios/vendas",
    "relatorio_vendas",
    require_admin_auth(relatorio_controller.relatorio_vendas),
    methods=["GET"],
)

/**
 * Middleware de autenticação Bearer (HMAC-SHA256) e autorização administrativa / self-or-admin.
 */

const UserModel = require('../models/user.model');
const { verifyAuthToken } = require('../services/security.service');

/**
 * Extrai, valida assinatura HMAC-SHA256 e revalida existência do usuário no SQLite.
 */
async function _authenticateBearerUser(req, res) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticação não fornecido' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  const userData = verifyAuthToken(token);
  if (!userData) {
    res.status(401).json({ error: 'Token inválido ou expirado' });
    return null;
  }

  const dbUser = userData.id ? await UserModel.findById(userData.id) : null;
  if (!dbUser) {
    res.status(401).json({ error: 'Token inválido ou usuário inexistente' });
    return null;
  }

  return { userData, dbUser };
}

/**
 * Protege rotas administrativas exigindo Bearer token assinado e revalidando role === 'admin' no SQLite.
 */
async function requireAdmin(req, res, next) {
  try {
    const auth = await _authenticateBearerUser(req, res);
    if (!auth) return;

    const { userData, dbUser } = auth;
    if (userData.role !== 'admin' || dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Acesso restrito a administradores' });
    }

    req.user = dbUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Protege rotas de conta exigindo Bearer token assinado do próprio usuário ou de um administrador.
 */
async function requireSelfOrAdmin(req, res, next) {
  try {
    const auth = await _authenticateBearerUser(req, res);
    if (!auth) return;

    const { dbUser } = auth;
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'ID de usuário inválido' });
    }

    if (dbUser.role !== 'admin' && Number(dbUser.id) !== targetId) {
      return res.status(403).json({
        error: 'Acesso negado: requer permissão do próprio usuário ou de um administrador'
      });
    }

    req.user = dbUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  requireAdmin,
  requireSelfOrAdmin
};

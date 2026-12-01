/**
 * Controller de Usuários.
 */

const UserModel = require('../models/user.model');

async function deleteUser(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Token de autenticação não fornecido' });
    }

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de usuário inválido' });
    }

    if (req.user.role !== 'admin' && Number(req.user.id) !== id) {
      return res.status(403).json({
        error: 'Acesso negado: requer permissão do próprio usuário ou de um administrador'
      });
    }

    const targetUser = await UserModel.findById(id);
    if (!targetUser) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }
    if (targetUser.role === 'admin') {
      return res.status(403).json({ error: 'Não é permitido excluir contas administrativas' });
    }

    await UserModel.deleteUser(id);
    return res.send("Usuário deletado, e matrículas e pagamentos associados foram limpos com integridade.");
  } catch (err) {
    next(err);
  }
}

module.exports = {
  deleteUser
};

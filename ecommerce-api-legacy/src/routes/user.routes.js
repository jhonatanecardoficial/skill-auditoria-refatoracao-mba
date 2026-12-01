/**
 * Rotas de Usuário.
 */

const express = require('express');
const { deleteUser } = require('../controllers/user.controller');
const { requireSelfOrAdmin } = require('../middlewares/authMiddleware');

const router = express.Router();

router.delete('/users/:id', requireSelfOrAdmin, deleteUser);

module.exports = router;

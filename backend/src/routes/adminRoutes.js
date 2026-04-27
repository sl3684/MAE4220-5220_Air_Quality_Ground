const express = require('express');
const adminController = require('../controller/adminController');

const router = express.Router();

router.post('/admins/register', adminController.register);
router.post('/admins/login', adminController.login);

module.exports = router;

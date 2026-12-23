const express=require('express'); const c=require('../controllers/auth.controller'); const router=express.Router();
router.post('/auth/register',c.register); router.post('/auth/login',c.login); module.exports=router;

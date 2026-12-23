const bcrypt=require('bcryptjs');
const crypto=require('node:crypto');
const {connect,close,run,get}=require('../database/sqlite');
(async()=>{try{
 await connect();
 const accounts=[{email:process.env.SEED_ADMIN_EMAIL,password:process.env.SEED_ADMIN_PASSWORD,name:'Campus Administrator',role:'admin'},{email:process.env.SEED_SECURITY_EMAIL,password:process.env.SEED_SECURITY_PASSWORD,name:'Campus Security',role:'security'}];
 for(const a of accounts){if(!a.email||!a.password||a.password.startsWith('replace-')){console.log(`Skipped ${a.role}: set its email and password in .env`);continue;}const email=a.email.toLowerCase();if(await get('SELECT id FROM users WHERE email=?',[email])){console.log(`${a.role} already exists: ${email}`);continue;}const id=crypto.randomBytes(12).toString('hex');const hash=await bcrypt.hash(a.password,12);await run('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)',[id,a.name,email,hash,a.role]);console.log(`Created ${a.role}: ${email}`);}
}catch(e){console.error(e);process.exitCode=1;}finally{await close().catch(()=>{});}})();

const app=require('./app');
const config=require('../config');
const {connect,close}=require('../database/sqlite');
(async()=>{
 if(!config.jwtSecret||config.jwtSecret.length<32) throw new Error('JWT_SECRET must be set to at least 32 characters in .env');
 await connect();
 const port=Number(process.env.SQLITE_PORT||3001);
 const server=app.listen(port,()=>console.log(`Campus Lost and Found SQLite API: http://localhost:${port}`));
 const shutdown=()=>server.close(async()=>{await close();process.exit(0);});
 process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
})().catch(async e=>{console.error('Startup failed:',e.message);await close().catch(()=>{});process.exit(1);});

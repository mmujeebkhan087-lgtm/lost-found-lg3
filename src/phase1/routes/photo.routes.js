const express=require('express');
const multer=require('multer');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const config=require('../../config');
const {get,run}=require('../../database/sqlite');
const {authenticate}=require('../middleware/auth');
const {bad}=require('../../shared/errors');
const router=express.Router();
const allowed=new Set(['image/jpeg','image/png','image/webp']);
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:config.maxPhotoBytes,files:1},fileFilter(_req,file,cb){cb(allowed.has(file.mimetype)?null:bad('Only JPEG, PNG and WEBP images are allowed'),allowed.has(file.mimetype));}});
router.post('/items/:id/photo',authenticate,upload.single('photo'),async(req,res,next)=>{let savedPath;try{
  if(!/^[a-f0-9]{24}$/.test(req.params.id)) throw bad('Invalid item id');
  if(!req.file) throw bad('Upload one image using form field photo');
  const item=await get('SELECT id,created_by,photo_path FROM items WHERE id=?',[req.params.id]);
  if(!item) return res.status(404).json({success:false,message:'Item not found'});
  if(req.user.role==='student' && item.created_by!==req.user.id) return res.status(403).json({success:false,message:'You can upload photos only to your own items'});
  const ext={ 'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[req.file.mimetype];
  await fs.mkdir(config.uploadDir,{recursive:true}); const filename=`${req.params.id}-${crypto.randomBytes(8).toString('hex')}${ext}`; savedPath=path.join(config.uploadDir,filename);
  await fs.writeFile(savedPath,req.file.buffer,{flag:'wx'});
  await run('UPDATE items SET photo_path=? WHERE id=?',[`/uploads/${filename}`,req.params.id]);
  if(item.photo_path){const old=path.join(config.uploadDir,path.basename(item.photo_path));await fs.unlink(old).catch(()=>{});}
  res.status(201).json({success:true,data:{item_id:req.params.id,photo_path:`/uploads/${filename}`}});
}catch(e){if(savedPath) await fs.unlink(savedPath).catch(()=>{});next(e);}});
module.exports=router;

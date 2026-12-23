const express=require('express');
const {all}=require('../../database/sqlite');
const {authenticate}=require('../middleware/auth');
const router=express.Router();
router.get('/items/search',authenticate,async(req,res,next)=>{try{
  const page=Math.max(1,Number.parseInt(req.query.page||'1',10)||1);
  const limit=Math.min(50,Math.max(1,Number.parseInt(req.query.limit||'10',10)||10));
  const sortAllowed={date:'i.event_date',title:'i.title',created:'i.created_at'};
  const sort=sortAllowed[req.query.sort]||sortAllowed.date;
  const direction=String(req.query.order||'desc').toLowerCase()==='asc'?'ASC':'DESC';
  const clauses=[]; const params=[];
  if(req.query.type){if(!['lost','found'].includes(req.query.type)) return res.status(400).json({success:false,message:'type must be lost or found'});clauses.push('i.type=?');params.push(req.query.type);}
  if(req.query.status){if(!['open','claimed','returned','disposed'].includes(req.query.status)) return res.status(400).json({success:false,message:'Invalid status'});clauses.push('i.status=?');params.push(req.query.status);}
  if(req.query.q){clauses.push('(i.title LIKE ? COLLATE NOCASE OR i.description LIKE ? COLLATE NOCASE)');params.push(`%${req.query.q}%`,`%${req.query.q}%`);}
  if(req.query.category_id){clauses.push('i.category_id=?');params.push(req.query.category_id);}
  if(req.query.location_id){clauses.push('i.location_id=?');params.push(req.query.location_id);}
  const where=clauses.length?`WHERE ${clauses.join(' AND ')}`:'';
  const count=await all(`SELECT COUNT(*) AS total FROM items i ${where}`,params);
  const rows=await all(`SELECT i.*,c.name AS category,l.name AS location,u.name AS created_by_name FROM items i JOIN categories c ON c.id=i.category_id JOIN locations l ON l.id=i.location_id JOIN users u ON u.id=i.created_by ${where} ORDER BY ${sort} ${direction} LIMIT ? OFFSET ?`,[...params,limit,(page-1)*limit]);
  res.json({success:true,data:rows,pagination:{page,limit,total:count[0].total,pages:Math.ceil(count[0].total/limit)}});
}catch(e){next(e);}});
module.exports=router;

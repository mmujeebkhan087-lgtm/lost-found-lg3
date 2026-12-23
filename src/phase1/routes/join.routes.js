const express=require('express'); const {all}=require('../../database/sqlite'); const {authenticate}=require('../middleware/auth');
const router=express.Router();
// JOIN #1: enriched item listing with category, location and creator.
router.get('/joined/items',authenticate,async(req,res,next)=>{try{const rows=await all(`SELECT i.id,i.type,i.title,i.description,i.event_date,i.status,c.name AS category,l.name AS location,u.name AS reported_by FROM items i JOIN categories c ON c.id=i.category_id JOIN locations l ON l.id=i.location_id JOIN users u ON u.id=i.created_by ORDER BY i.event_date DESC`);res.json({success:true,data:rows});}catch(e){next(e);}});
// JOIN #2: reports with item, category, location and reporter details.
router.get('/joined/reports',authenticate,async(req,res,next)=>{try{const rows=await all(`SELECT r.id AS report_id,r.status AS report_status,r.created_at,i.id AS item_id,i.type,i.title,i.event_date,i.status AS item_status,c.name AS category,l.name AS location,u.name AS reporter FROM reports r JOIN items i ON i.id=r.item_id JOIN categories c ON c.id=i.category_id JOIN locations l ON l.id=i.location_id JOIN users u ON u.id=r.reporter_id ORDER BY r.created_at DESC`);res.json({success:true,data:rows});}catch(e){next(e);}});
module.exports=router;

const crypto = require('node:crypto');
const { run, get, all } = require('../../database/sqlite');
const { bad } = require('../../shared/errors');
const { str, oneOf, date } = require('../../shared/validate');

const idOk = id => /^[a-f0-9]{24}$/.test(String(id || ''));
const definitions = {
  categories: { columns: ['name'], roles: ['admin'], validate(b) { return { name: str(b, 'name', { max: 100 }) }; } },
  locations: { columns: ['name'], roles: ['admin'], validate(b) { return { name: str(b, 'name', { max: 100 }) }; } },
  items: { columns: ['type','title','description','category_id','location_id','event_date','status'], roles: ['student','security','admin'], validate(b, req, current) {
    const v = { type: oneOf(b,'type',['lost','found']), title: str(b,'title',{max:150}), description: str(b,'description',{required:false,max:2000}) || '', category_id: str(b,'category_id',{max:24}), location_id: str(b,'location_id',{max:24}), event_date: date(b,'event_date'), status: current?.status || 'open' };
    if (!idOk(v.category_id) || !idOk(v.location_id)) throw bad('category_id and location_id must be valid ids');
    if (b.status !== undefined) { if (!['admin','security'].includes(req.user.role)) throw bad('Only security or admin can change item status'); v.status = oneOf(b,'status',['open','claimed','returned','disposed']); }
    return v;
  } },
  reports: { columns: ['item_id','reporter_id','status','closed_at'], roles: ['student','security','admin'], validate(b,req,current) { if(b.status !== undefined && !['admin','security'].includes(req.user.role)) throw bad('Only security or admin can close reports'); if(!idOk(b.item_id || current?.item_id)) throw bad('item_id must be a valid id'); return { item_id:b.item_id || current.item_id, reporter_id:current?.reporter_id || req.user.id, status:b.status ? oneOf(b,'status',['open','closed']) : (current?.status || 'open'), closed_at:b.closed_at || current?.closed_at || null }; } },
  claims: { columns: ['item_id','claimant_id','lost_item_id','message','status'], roles: ['student','security','admin'], validate(b,req,current) { if(b.status !== undefined && !['admin','security'].includes(req.user.role)) throw bad('Only security or admin can decide claims'); const itemId=b.item_id || current?.item_id; if(!idOk(itemId)) throw bad('item_id must be a valid id'); const lost=b.lost_item_id ?? current?.lost_item_id ?? null; if(lost && !idOk(lost)) throw bad('lost_item_id must be a valid id'); return { item_id:itemId, claimant_id:current?.claimant_id || req.user.id, lost_item_id:lost, message:str(b,'message',{required:false,max:1000}) ?? current?.message ?? '', status:b.status ? oneOf(b,'status',['pending','approved','rejected']) : (current?.status || 'pending') }; } },
  handovers: { columns: ['claim_id','confirmed_by','notes'], roles: ['security','admin'], validate(b,req,current) { const claimId=b.claim_id || current?.claim_id; if(!idOk(claimId)) throw bad('claim_id must be a valid id'); return { claim_id:claimId, confirmed_by:current?.confirmed_by || req.user.id, notes:str(b,'notes',{required:false,max:1000}) ?? current?.notes ?? '' }; } }
};
function createController(resource) {
  const def = definitions[resource];
  return {
    async list(req,res,next) { try { const rows=await all(`SELECT * FROM ${resource} ORDER BY rowid DESC LIMIT 100`); res.json({success:true,data:rows}); } catch(e){next(e);} },
    async read(req,res,next) { try { if(!idOk(req.params.id)) throw bad('Invalid resource id'); const row=await get(`SELECT * FROM ${resource} WHERE id=?`,[req.params.id]); if(!row) return res.status(404).json({success:false,message:'Resource not found'}); res.json({success:true,data:row}); } catch(e){next(e);} },
    async create(req,res,next) { try { const values=def.validate(req.body,req); if(resource==='items') values.created_by=req.user.id; const id=crypto.randomBytes(12).toString('hex'); const cols=Object.keys(values); await run(`INSERT INTO ${resource}(id,${cols.join(',')}) VALUES(${cols.map(()=>'?').concat('?').join(',')})`,[id,...cols.map(k=>values[k])]); res.status(201).json({success:true,data:await get(`SELECT * FROM ${resource} WHERE id=?`,[id])}); } catch(e){next(e);} },
    async update(req,res,next) { try { if(!idOk(req.params.id)) throw bad('Invalid resource id'); const current=await get(`SELECT * FROM ${resource} WHERE id=?`,[req.params.id]); if(!current) return res.status(404).json({success:false,message:'Resource not found'}); if(resource==='items' && req.user.role==='student' && current.created_by!==req.user.id) return res.status(403).json({success:false,message:'You can update only your own items'}); const values=def.validate(req.body,req,current); const cols=Object.keys(values).filter(k=>def.columns.includes(k)); if(!cols.length) throw bad('No valid fields supplied'); await run(`UPDATE ${resource} SET ${cols.map(k=>`${k}=?`).join(',')} WHERE id=?`,[...cols.map(k=>values[k]),req.params.id]); res.json({success:true,data:await get(`SELECT * FROM ${resource} WHERE id=?`,[req.params.id])}); } catch(e){next(e);} },
    async remove(req,res,next) { try { if(!idOk(req.params.id)) throw bad('Invalid resource id'); if(resource==='items' && req.user.role==='student') { const own=await get('SELECT id FROM items WHERE id=? AND created_by=?',[req.params.id,req.user.id]); if(!own) return res.status(403).json({success:false,message:'You can delete only your own items'}); } const result=await run(`DELETE FROM ${resource} WHERE id=?`,[req.params.id]); if(!result.changes) return res.status(404).json({success:false,message:'Resource not found'}); res.status(204).end(); } catch(e){next(e);} }
  };
}
module.exports={definitions,createController};

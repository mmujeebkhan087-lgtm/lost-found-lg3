const mongoose = require('mongoose');
const { Schema } = mongoose;

// Every document is sent to clients as { id, ...fields } with no _id / __v.
mongoose.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

const ref = (to, extra = {}) => ({ type: Schema.Types.ObjectId, ref: to, ...extra });
const created = { timestamps: { createdAt: 'created_at', updatedAt: false } };
const CI = { locale: 'en', strength: 2 }; // case-insensitive collation for unique names

const User = mongoose.model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  password_hash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'security', 'student'], required: true },
}, created));

const nameSchema = () => {
  const s = new Schema({ name: { type: String, required: true, trim: true } });
  s.index({ name: 1 }, { unique: true, collation: CI });
  return s;
};
const Category = mongoose.model('Category', nameSchema());
const Location = mongoose.model('Location', nameSchema());

const itemSchema = new Schema({
  type: { type: String, enum: ['lost', 'found'], required: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  category_id: ref('Category', { required: true }),
  location_id: ref('Location', { required: true }),
  event_date: { type: String, required: true },           // YYYY-MM-DD the item was lost / found
  photo_path: { type: String, default: null },
  status: { type: String, enum: ['open', 'claimed', 'returned', 'disposed'], default: 'open' },
  created_by: ref('User', { required: true }),
}, created);
itemSchema.index({ type: 1, status: 1, event_date: -1 });
itemSchema.index({ category_id: 1 });
itemSchema.index({ location_id: 1 });
const Item = mongoose.model('Item', itemSchema);

const reportSchema = new Schema({
  item_id: ref('Item', { required: true, unique: true }),
  reporter_id: ref('User', { required: true }),
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
  closed_at: { type: Date, default: null },
}, created);
reportSchema.index({ status: 1, created_at: 1 });
const Report = mongoose.model('Report', reportSchema);

const claimSchema = new Schema({
  item_id: ref('Item', { required: true }),               // the FOUND item being claimed
  claimant_id: ref('User', { required: true }),
  lost_item_id: ref('Item', { default: null }),           // optional: claimant's own lost report
  message: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  decided_by: ref('User', { default: null }),
  decided_at: { type: Date, default: null },
}, created);
claimSchema.index({ item_id: 1, status: 1 });
claimSchema.index({ claimant_id: 1 });
const Claim = mongoose.model('Claim', claimSchema);

const Handover = mongoose.model('Handover', new Schema({
  claim_id: ref('Claim', { required: true, unique: true }),
  confirmed_by: ref('User', { required: true }),
  notes: { type: String, default: '' },
  handed_over_at: { type: Date, default: Date.now },
}));

module.exports = { User, Category, Location, Item, Report, Claim, Handover, CI };

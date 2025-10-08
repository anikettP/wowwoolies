// backend/models/productModel.js
import mongoose from 'mongoose'

const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, required: true },
  price: { type: Number, required: true },
  // rate removed as requested
  image: { type: Array, required: true },
  category: { type: String, required: true },
  type: { type: String, default: 'String Art' },
  baseMaterial: { type: String },
  threadColor: { type: String },
  theme: { type: String },
  sizes: { type: Array, required: true },
  sizeDimensions: { type: Object, default: {} },
  bestseller: { type: Boolean, default: false },
  averageRating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  date: { type: Number, required: true }
})

const productModel = mongoose.models.product || mongoose.model('product', productSchema)
export default productModel

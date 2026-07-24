const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  productName: {
    type: String,
    required: true,
    trim: true,
  },
  description: {
    type: String,
    required: true,
    trim: true,
  },
  price: {
    type: Number,
    required: true,
  },
  color: {
    type: String,
    trim: true,
  },
  size: {
    type: String,
    trim: true,
  },
  stock: {
    type: Number,
    required: true,
    default: 0,
  },
  productImage: {
    type: String,
    required: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'manage-secret-auth-user',
    required: true,
  },
}, {
  timestamps: true,
});

const Product = mongoose.model('manage-secret-auth-product', productSchema);

module.exports = Product;
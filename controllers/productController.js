// backend/controllers/productController.js
import { v2 as cloudinary } from 'cloudinary'
import productModel from '../models/productModel.js'

const addProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      // rate removed
      category,
      type,
      baseMaterial,
      threadColor,
      theme,
      bestseller,
      sizes,
      sizeDimensions
    } = req.body

    const image1 = req.files.image1 && req.files.image1[0]
    const image2 = req.files.image2 && req.files.image2[0]
    const image3 = req.files.image3 && req.files.image3[0]
    const image4 = req.files.image4 && req.files.image4[0]
    const images = [image1, image2, image3, image4].filter(Boolean)

    const imagesUrl = await Promise.all(
      images.map(async (img) => {
        const uploaded = await cloudinary.uploader.upload(img.path, { resource_type: 'image' })
        return uploaded.secure_url
      })
    )

    const parsedSizes = JSON.parse(sizes || '[]')
    const parsedDims = JSON.parse(sizeDimensions || '{}')

    const product = new productModel({
      name,
      description,
      price: Number(price),
      // rate intentionally not saved
      category,
      type,
      baseMaterial,
      threadColor,
      theme,
      bestseller: bestseller === 'true' ? true : false,
      sizes: parsedSizes,
      sizeDimensions: parsedDims,
      image: imagesUrl,
      date: Date.now()
    })

    await product.save()
    res.json({ success: true, message: 'Product Added Successfully' })
  } catch (err) {
    console.log(err)
    res.json({ success: false, message: err.message })
  }
}

const listProducts = async (_, res) => {
  try {
    const products = await productModel.find({})
    res.json({ success: true, products })
  } catch (err) {
    res.json({ success: false, message: err.message })
  }
}

const removeProduct = async (req, res) => {
  try {
    await productModel.findByIdAndDelete(req.body.id)
    res.json({ success: true, message: 'Product Removed' })
  } catch (err) {
    res.json({ success: false, message: err.message })
  }
}

const singleProduct = async (req, res) => {
  try {
    const { productId } = req.body
    const product = await productModel.findById(productId)
    res.json({ success: true, product })
  } catch (err) {
    res.json({ success: false, message: err.message })
  }
}

export { addProduct, listProducts, removeProduct, singleProduct }

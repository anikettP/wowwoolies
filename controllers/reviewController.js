import Review from '../models/reviewModel.js';
import Product from '../models/productModel.js'; // optional for updating avg rating

// Add or update review (if unique index present, use upsert to allow update)
export const addOrUpdateReview = async (req, res) => {
  try {
    const { productId, rating, comment } = req.body;

    // safe user id resolution:
    // prefer req.user._id (if auth middleware sets req.user),
    // fallback to req.body.userId (your middleware was already setting this)
    const userId = (req.user && req.user._id) || req.body.userId;
    const name = (req.user && (req.user.name || req.user.email)) || req.body.name || '';

    if (!productId || !rating) return res.json({ success:false, message:'Missing fields' });

    if (!userId) {
      // keep same JSON shape as other endpoints
      return res.json({ success:false, message:'Not authorized' });
    }

    const reviewData = { productId, userId, name, rating, comment };

    // if you used unique index, either create or update existing
    const review = await Review.findOneAndUpdate(
      { productId, userId },
      reviewData,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // optional: update product average and count
    const agg = await Review.aggregate([
      { $match: { productId: review.productId } },
      { $group: { _id: '$productId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);

    if (agg && agg[0]) {
      await Product.findByIdAndUpdate(review.productId, {
        averageRating: agg[0].avgRating,
        reviewCount: agg[0].count
      }, { new: true }).catch(()=>{});
    }

    res.json({ success: true, review });
  } catch (err) {
    console.error(err);
    res.json({ success:false, message: err.message });
  }
};

// List reviews for a product (paginated)
export const listReviews = async (req, res) => {
  try {
    const { productId, page = 1, limit = 6 } = req.query;
    if (!productId) return res.json({ success:false, message:'productId required' });

    const skip = (Number(page) - 1) * Number(limit);
    const [reviews, total] = await Promise.all([
      Review.find({ productId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Review.countDocuments({ productId })
    ]);

    res.json({ success: true, reviews, total, page: Number(page), limit: Number(limit) });
  } catch (err) {
    console.error(err);
    res.json({ success:false, message: err.message });
  }
};

// Delete a review (admin or owner)
export const deleteReview = async (req, res) => {
  try {
    const { id } = req.params;

    // safe user resolution (support req.user or req.body.userId)
    const user = req.user || (req.body && req.body.userId ? { _id: req.body.userId, isAdmin: req.body.isAdmin } : null);

    if (!user || !user._id) {
      return res.status(401).json({ success:false, message:'Not authorized' });
    }

    // find the review first (to check ownership)
    const review = await Review.findById(id);
    if (!review) return res.json({ success:false, message:'Not found' });

    // only author or admin can delete
    if (String(review.userId) !== String(user._id) && !user.isAdmin) {
      return res.status(403).json({ success:false, message:'Not authorized' });
    }

    // model-level delete (works even if `review` was a plain object)
    await Review.findByIdAndDelete(id);

    res.json({ success:true });
  } catch (err) {
    console.error(err);
    res.json({ success:false, message: err.message });
  }
};

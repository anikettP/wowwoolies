import express from 'express';
import { addOrUpdateReview, listReviews, deleteReview } from '../controllers/reviewController.js';
import auth from '../middleware/auth.js'; // ensure this checks token & sets req.user
const router = express.Router();

router.get('/list', listReviews); // ?productId=...&page=1&limit=6
router.post('/add', auth, addOrUpdateReview);
router.delete('/:id', auth, deleteReview);

export default router;

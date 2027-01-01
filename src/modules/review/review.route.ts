import { Router } from "express";
import { verifyToken } from "../../middlewares/auth";
import * as reviewController from "./review.controller";

const router = Router();

router.get("/product/:productId", reviewController.getProductReviews);
router.get("/product/:productId/mine", verifyToken, reviewController.getMyReviewEligibility);
router.put("/product/:productId", verifyToken, reviewController.upsertReview);

export default router;

import { Router } from "express";
import { verifyAdmin, verifySeller, verifyToken } from "../../middlewares/auth";
import * as orderController from "./order.controller";

const router = Router();

// Static routes first
router.post("/prepare-checkout", verifyToken, orderController.prepareCheckout);
router.post("/attach-session", verifyToken, orderController.attachSession);
router.post("/abandon-checkout", verifyToken, orderController.abandonCheckout);

router.get("/my", verifyToken, orderController.getMyOrders);
router.get("/seller", verifyToken, verifySeller, orderController.getSellerOrders);
router.get("/admin", verifyToken, verifyAdmin, orderController.getAdminOrders);
router.get("/download/:productId", verifyToken, orderController.getDownloadUrl);

router.patch("/:id/cancel", verifyToken, orderController.cancelOrder);

// Guide Section 7 — POST /api/orders (mounted under /api/v1/orders)
router.post("/", verifyToken, orderController.createOrder);

export default router;

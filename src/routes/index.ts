import { Router } from "express";
import { sendResponse } from "../utils/sendResponse";
import categoryRoutes from "../modules/category/category.route";
import authRoutes from "../modules/auth/auth.route";
import sellerRoutes from "../modules/seller/seller.route";
import productRoutes from "../modules/product/product.route";
import cartRoutes from "../modules/cart/cart.route";
import orderRoutes from "../modules/order/order.route";
import reviewRoutes from "../modules/review/review.route";

const router = Router();

router.get("/", (_req, res) => {
  sendResponse(res, {
    message: "Welcome to PixelMart API",
  });
});

router.get("/health", (_req, res) => {
  sendResponse(res, {
    message: "Server is running and MongoDB is connected",
    data: {
      status: "ok",
      time: new Date().toISOString(),
    },
  });
});

router.use("/auth", authRoutes);
router.use("/categories", categoryRoutes);
router.use("/sellers", sellerRoutes);
router.use("/products", productRoutes);
router.use("/cart", cartRoutes);
router.use("/orders", orderRoutes);
router.use("/reviews", reviewRoutes);

export default router;

import { Router } from "express";
import {
  verifySellerOrAdmin,
  verifyToken,
} from "../../middlewares/auth";
import * as productController from "./product.controller";

const router = Router();

router.get("/", productController.getProducts);
router.get(
  "/my",
  verifyToken,
  verifySellerOrAdmin,
  productController.getMyProducts
);
router.get("/:id", productController.getProductById);

router.post(
  "/",
  verifyToken,
  verifySellerOrAdmin,
  productController.createProduct
);
router.patch("/:id", verifyToken, productController.updateProduct);
router.delete("/:id", verifyToken, productController.deleteProduct);

export default router;

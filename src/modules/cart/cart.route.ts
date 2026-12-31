import { Router } from "express";
import { verifyToken } from "../../middlewares/auth";
import * as cartController from "./cart.controller";

const router = Router();

router.get("/", verifyToken, cartController.getCart);
router.post("/", verifyToken, cartController.addToCart);
router.delete("/", verifyToken, cartController.clearCart);
router.delete("/:productId", verifyToken, cartController.removeFromCart);

export default router;

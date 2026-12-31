import { Router } from "express";
import { verifyAdmin, verifyToken } from "../../middlewares/auth";
import * as sellerController from "./seller.controller";

const router = Router();

router.post("/apply", verifyToken, sellerController.applyForSeller);
router.get(
  "/my-application",
  verifyToken,
  sellerController.getMyApplication
);
router.get(
  "/applications",
  verifyToken,
  verifyAdmin,
  sellerController.getApplications
);
router.patch(
  "/applications/:id/status",
  verifyToken,
  verifyAdmin,
  sellerController.reviewApplication
);

export default router;

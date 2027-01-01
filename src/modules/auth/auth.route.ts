import { Router } from "express";
import { verifyAdmin, verifyToken } from "../../middlewares/auth";
import * as authController from "./auth.controller";

const router = Router();

router.get("/me", verifyToken, authController.getMe);
router.get("/users", verifyToken, verifyAdmin, authController.getUsers);
router.patch("/users/:id/role", verifyToken, verifyAdmin, authController.updateUserRole);
router.patch("/users/:id/status", verifyToken, verifyAdmin, authController.updateUserStatus);

export default router;

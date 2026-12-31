import { Router } from "express";
import { verifyToken } from "../../middlewares/auth";
import * as authController from "./auth.controller";

const router = Router();

router.get("/me", verifyToken, authController.getMe);

export default router;

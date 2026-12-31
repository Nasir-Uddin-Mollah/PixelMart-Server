import { Router } from "express";
import * as categoryController from "./category.controller";
import { verifyAdmin, verifyToken } from "../../middlewares/auth";

const router = Router();

router.get("/", categoryController.getAllCategories);
router.post("/", verifyToken, verifyAdmin, categoryController.createCategory);

export default router;

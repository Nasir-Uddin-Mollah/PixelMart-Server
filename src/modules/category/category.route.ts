import { Router } from "express";
import * as categoryController from "./category.controller";
import { verifyAdmin, verifyToken } from "../../middlewares/auth";

const router = Router();

router.get("/", categoryController.getAllCategories);
router.get("/admin", verifyToken, verifyAdmin, categoryController.getAllCategoriesAdmin);
router.post("/", verifyToken, verifyAdmin, categoryController.createCategory);
router.patch("/:id/status", verifyToken, verifyAdmin, categoryController.updateCategoryStatus);

export default router;

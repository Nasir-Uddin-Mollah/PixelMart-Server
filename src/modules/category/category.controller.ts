import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as categoryService from "./category.service";

export const createCategory = async (req: Request, res: Response) => {
  const { name } = req.body;

  if (!name || typeof name !== "string" || !name.trim()) {
    throw new AppError(400, "Category name is required");
  }

  const category = await categoryService.createCategory(name);

  sendResponse(res, {
    statusCode: 201,
    message: "Category created successfully",
    data: category,
  });
};

export const getAllCategories = async (_req: Request, res: Response) => {
  const categories = await categoryService.getAllCategories();

  sendResponse(res, {
    message: "Categories retrieved successfully",
    data: categories,
  });
};

export const getAllCategoriesAdmin = async (_req: Request, res: Response) => {
  const categories = await categoryService.getAllCategoriesAdmin();

  sendResponse(res, {
    message: "Categories retrieved successfully",
    data: categories,
  });
};

export const updateCategoryStatus = async (req: Request, res: Response) => {
  const idParam = req.params.id;
  const id = Array.isArray(idParam) ? idParam[0] : idParam;
  const { isActive } = req.body as { isActive?: unknown };

  if (typeof isActive !== "boolean") {
    throw new AppError(400, "isActive must be a boolean");
  }

  const category = await categoryService.updateCategoryStatus(id || "", isActive);

  sendResponse(res, {
    message: "Category updated successfully",
    data: category,
  });
};

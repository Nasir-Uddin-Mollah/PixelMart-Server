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

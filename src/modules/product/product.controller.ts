import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as productService from "./product.service";
import { ProductInput } from "./product.service";
import { ProductStatus } from "./product.interface";

const strQuery = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const parseArrayField = (value: unknown): string[] | undefined => {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === "string");
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
};

const parseBody = (body: Record<string, unknown>): ProductInput => {
  return {
    ...(body.title !== undefined ? { title: String(body.title) } : {}),
    ...(body.description !== undefined
      ? { description: String(body.description) }
      : {}),
    ...(body.price !== undefined && body.price !== ""
      ? { price: Number(body.price) }
      : {}),
    ...(body.discountPrice !== undefined
      ? {
          discountPrice:
            body.discountPrice === null || body.discountPrice === ""
              ? null
              : Number(body.discountPrice),
        }
      : {}),
    ...(body.categoryId !== undefined
      ? { categoryId: String(body.categoryId) }
      : {}),
    ...(body.images !== undefined ? { images: parseArrayField(body.images) } : {}),
    ...(body.tags !== undefined ? { tags: parseArrayField(body.tags) } : {}),
    ...(body.fileUrl !== undefined ? { fileUrl: String(body.fileUrl) } : {}),
    ...(body.status !== undefined
      ? { status: body.status as ProductStatus }
      : {}),
  };
};

export const getProducts = async (req: Request, res: Response) => {
  const result = await productService.getPublicProducts({
    search: strQuery(req.query.search),
    category: strQuery(req.query.category),
    sort: strQuery(req.query.sort),
    minPrice: strQuery(req.query.minPrice),
    maxPrice: strQuery(req.query.maxPrice),
    page: strQuery(req.query.page),
    limit: strQuery(req.query.limit),
  });

  sendResponse(res, {
    message: "Products retrieved successfully",
    data: result,
  });
};

export const getMyProducts = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const products = await productService.getMyProducts(req.user);

  sendResponse(res, {
    message: "Products retrieved successfully",
    data: {
      role: req.user.role,
      products,
    },
  });
};

export const getProductById = async (req: Request, res: Response) => {
  const idParam = req.params.id;
  const id = Array.isArray(idParam) ? idParam[0] : idParam;
  const product = await productService.getProductById(id || "");

  sendResponse(res, {
    message: "Product retrieved successfully",
    data: product,
  });
};

export const createProduct = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const product = await productService.createProduct(
    req.user.id,
    parseBody(req.body)
  );

  sendResponse(res, {
    statusCode: 201,
    message: "Product created successfully",
    data: product,
  });
};

export const updateProduct = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const idParam = req.params.id;
  const id = Array.isArray(idParam) ? idParam[0] : idParam;

  const product = await productService.updateProduct(
    id || "",
    req.user,
    parseBody(req.body)
  );

  sendResponse(res, {
    message: "Product updated successfully",
    data: product,
  });
};

export const deleteProduct = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const idParam = req.params.id;
  const id = Array.isArray(idParam) ? idParam[0] : idParam;

  await productService.deleteProduct(id || "", req.user);

  sendResponse(res, {
    message: "Product deleted successfully",
  });
};

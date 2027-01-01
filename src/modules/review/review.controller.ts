import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as reviewService from "./review.service";

const getParam = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] || "" : value || "";

export const getProductReviews = async (req: Request, res: Response) => {
  const productId = getParam(req.params.productId);
  const result = await reviewService.getProductReviews(productId);

  sendResponse(res, {
    message: "Product reviews retrieved successfully",
    data: result,
  });
};

export const getMyReviewEligibility = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const productId = getParam(req.params.productId);
  const result = await reviewService.getMyReviewEligibility(req.user, productId);

  sendResponse(res, {
    message: "Review eligibility retrieved successfully",
    data: result,
  });
};

export const upsertReview = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const productId = getParam(req.params.productId);
  const result = await reviewService.upsertReview(req.user, productId, {
    rating: req.body?.rating,
    comment: req.body?.comment,
  });

  sendResponse(res, {
    statusCode: 201,
    message: "Review saved successfully",
    data: result,
  });
};

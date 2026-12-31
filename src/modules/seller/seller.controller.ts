import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as sellerService from "./seller.service";

export const applyForSeller = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const { storeName, storeDescription, phone } = req.body;

  if (!storeName || typeof storeName !== "string" || storeName.trim().length < 2) {
    throw new AppError(400, "Store name must be at least 2 characters");
  }

  if (
    !storeDescription ||
    typeof storeDescription !== "string" ||
    storeDescription.trim().length < 10
  ) {
    throw new AppError(400, "Store description must be at least 10 characters");
  }

  if (phone !== undefined && typeof phone !== "string") {
    throw new AppError(400, "Phone must be a string");
  }

  const application = await sellerService.applyForSeller(req.user.id, {
    storeName,
    storeDescription,
    phone,
  });

  sendResponse(res, {
    statusCode: 201,
    message:
      application.status === "pending"
        ? "Seller application submitted successfully. Waiting for admin review."
        : "Seller application saved",
    data: application,
  });
};

export const getMyApplication = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const application = await sellerService.getMyApplication(req.user.id);

  sendResponse(res, {
    message: "Seller application retrieved successfully",
    data: {
      role: req.user.role,
      application,
    },
  });
};

export const getApplications = async (req: Request, res: Response) => {
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;
  const applications = await sellerService.getApplications(status);

  sendResponse(res, {
    message: "Seller applications retrieved successfully",
    data: applications,
  });
};

export const reviewApplication = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const { status, reviewNote } = req.body;

  if (status !== "approved" && status !== "rejected") {
    throw new AppError(400, "Status must be either approved or rejected");
  }

  if (reviewNote !== undefined && typeof reviewNote !== "string") {
    throw new AppError(400, "Review note must be a string");
  }

  const idParam = req.params.id;
  const applicationId = Array.isArray(idParam) ? idParam[0] : idParam;

  const updated = await sellerService.reviewApplication(
    applicationId || "",
    req.user.id,
    status,
    reviewNote
  );

  sendResponse(res, {
    message:
      status === "approved"
        ? "Seller application approved. User role updated to seller."
        : "Seller application rejected.",
    data: updated,
  });
};

import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as authService from "./auth.service";

export const getMe = async (req: Request, res: Response) => {
  sendResponse(res, {
    message: "Authenticated user retrieved successfully",
    data: req.user,
  });
};

export const getUsers = async (req: Request, res: Response) => {
  const role = typeof req.query.role === "string" ? req.query.role : undefined;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const search = typeof req.query.search === "string" ? req.query.search : undefined;

  const users = await authService.getUsers({ role, status, search });

  sendResponse(res, {
    message: "Users retrieved successfully",
    data: users,
  });
};

export const updateUserRole = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const idParam = req.params.id;
  const targetUserId = Array.isArray(idParam) ? idParam[0] : idParam;
  const { role } = req.body as { role?: string };

  if (role !== "buyer" && role !== "seller" && role !== "admin") {
    throw new AppError(400, "Role must be buyer, seller, or admin");
  }

  const updated = await authService.updateUserRole(targetUserId || "", req.user.id, role);

  sendResponse(res, {
    message: "User role updated successfully",
    data: updated,
  });
};

export const updateUserStatus = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const idParam = req.params.id;
  const targetUserId = Array.isArray(idParam) ? idParam[0] : idParam;
  const { accountStatus } = req.body as { accountStatus?: string };

  if (accountStatus !== "active" && accountStatus !== "blocked") {
    throw new AppError(400, "accountStatus must be active or blocked");
  }

  const updated = await authService.updateUserStatus(
    targetUserId || "",
    req.user.id,
    accountStatus
  );

  sendResponse(res, {
    message:
      accountStatus === "blocked"
        ? "User blocked successfully"
        : "User unblocked successfully",
    data: updated,
  });
};

import { Request, Response } from "express";
import { sendResponse } from "../../utils/sendResponse";

export const getMe = async (req: Request, res: Response) => {
  sendResponse(res, {
    message: "Authenticated user retrieved successfully",
    data: req.user,
  });
};

import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as cartService from "./cart.service";

export const getCart = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const cart = await cartService.getCart(req.user.id);

  sendResponse(res, {
    message: "Cart retrieved successfully",
    data: cart,
  });
};

export const addToCart = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const cart = await cartService.addToCart(req.user, req.body?.productId);

  sendResponse(res, {
    message: "Product added to cart",
    data: cart,
  });
};

export const removeFromCart = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const param = req.params.productId;
  const productId = Array.isArray(param) ? param[0] : param;

  const cart = await cartService.removeFromCart(req.user.id, productId || "");

  sendResponse(res, {
    message: "Product removed from cart",
    data: cart,
  });
};

export const clearCart = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const cart = await cartService.clearCart(req.user.id);

  sendResponse(res, {
    message: "Cart cleared successfully",
    data: cart,
  });
};

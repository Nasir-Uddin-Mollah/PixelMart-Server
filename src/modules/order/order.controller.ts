import { Request, Response } from "express";
import AppError from "../../errors/AppError";
import { sendResponse } from "../../utils/sendResponse";
import * as orderService from "./order.service";

const getParam = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] || "" : value || "";

// Called server-to-server by Next.js /api/checkout_sessions (with user JWT)
export const prepareCheckout = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.prepareCheckout(req.user, {
    type: req.body?.type,
    productIds: req.body?.productIds,
    productId: req.body?.productId,
    fromCart: req.body?.fromCart,
    orderId: req.body?.orderId,
  });

  sendResponse(res, {
    statusCode: 201,
    message: "Order details prepared from database",
    data: result,
  });
};

export const attachSession = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.attachStripeSession(req.user, {
    orderIds: req.body?.orderIds,
    stripeSessionId: req.body?.stripeSessionId,
  });

  sendResponse(res, {
    message: "Checkout session linked to orders",
    data: result,
  });
};

export const abandonCheckout = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.abandonCheckout(
    req.user,
    req.body?.checkoutGroupId
  );

  sendResponse(res, {
    message: "Unpaid checkout orders cleaned up",
    data: result,
  });
};

// Guide Section 7: POST /api/orders — save order after Success Page verification
export const createOrder = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.createOrderFromSuccess(
    req.user,
    req.body || {}
  );

  sendResponse(res, {
    statusCode: result.paid ? 201 : 200,
    message: result.paid
      ? "Order recorded and payment confirmed"
      : "Stripe session is not paid yet",
    data: result,
  });
};

export const getMyOrders = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.getBuyerOrders(req.user.id);

  sendResponse(res, {
    message: "Your orders retrieved successfully",
    data: result,
  });
};

export const getSellerOrders = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.getSellerOrders(req.user.id);

  sendResponse(res, {
    message: "Store orders retrieved successfully",
    data: result,
  });
};

export const getAdminOrders = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const result = await orderService.getAdminOrders({
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    paymentStatus:
      typeof req.query.paymentStatus === "string"
        ? req.query.paymentStatus
        : undefined,
  });

  sendResponse(res, {
    message: "Platform orders retrieved successfully",
    data: result,
  });
};

export const cancelOrder = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const id = getParam(req.params.id);
  const order = await orderService.cancelOrder(req.user, id);

  sendResponse(res, {
    message: "Order cancelled successfully",
    data: order,
  });
};

export const getDownloadUrl = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }

  const productId = getParam(req.params.productId);
  const result = await orderService.getDownloadForProduct(req.user, productId);

  sendResponse(res, {
    message: "Download link ready",
    data: result,
  });
};

export const stripeWebhook = async (req: Request, res: Response) => {
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError(400, "Webhook requires raw request body");
  }

  const signature = req.headers["stripe-signature"];
  const result = await orderService.handleWebhookEvent(
    req.body,
    typeof signature === "string" ? signature : undefined
  );

  res.status(200).json(result);
};

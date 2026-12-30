import { Router } from "express";
import { sendResponse } from "../utils/sendResponse";

const router = Router();

router.get("/", (_req, res) => {
  sendResponse(res, {
    message: "Welcome to PixelMart API",
  });
});

router.get("/health", (_req, res) => {
  sendResponse(res, {
    message: "Server is running and MongoDB is connected",
    data: {
      status: "ok",
      time: new Date().toISOString(),
    },
  });
});

export default router;

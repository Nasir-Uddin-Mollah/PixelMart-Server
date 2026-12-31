import express from "express";
import cors from "cors";
import router from "./routes";
import notFound from "./middlewares/notFound";
import globalErrorHandler from "./middlewares/globalErrorHandler";
import { stripeWebhook } from "./modules/order/order.controller";
import { connectDB } from "./config/db";

const app = express();

app.use(cors());

// Ensure MongoDB is connected for both traditional server and Vercel serverless
app.use(async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

// Stripe webhook needs the raw request body for signature verification
app.post(
  "/api/v1/orders/webhook/stripe",
  express.raw({ type: "*/*" }),
  (req, res, next) => {
    Promise.resolve(stripeWebhook(req, res)).catch(next);
  }
);

app.use(express.json());

app.get("/", (_req, res) => {
  res.send("PixelMart Backend is running!");
});

app.use("/api/v1", router);

app.use(notFound);
app.use(globalErrorHandler);

export default app;

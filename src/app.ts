import express from "express";
import cors from "cors";
import router from "./routes";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("PixelMart Backend is running!");
});

app.use("/api/v1", router);

export default app;

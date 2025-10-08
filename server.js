// backend/server.js
import express from "express";
import cors from "cors";
import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";

import connectDB from "./config/mongodb.js";
import connectCloudinary from "./config/cloudinary.js";

import userRouter from "./routes/userRoute.js";
import productRouter from "./routes/productRoute.js";
import cartRouter from "./routes/cartRoute.js";
import orderRouter from "./routes/orderRoute.js";
import reviewRoute from "./routes/reviewRoute.js";

const app = express();
const port = process.env.PORT || 4000;

// Connect services
connectDB();
connectCloudinary();

// Middlewares
app.use(express.json());
app.use(cors());

// API routes (keep these before static serving)
app.use("/api/user", userRouter);
app.use("/api/product", productRouter);
app.use("/api/cart", cartRouter);
app.use("/api/order", orderRouter);
app.use("/api/review", reviewRoute);

// Serve static builds (frontend + admin)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve user frontend at /
app.use(express.static(path.join(__dirname, "client", "dist")));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "client", "dist", "index.html"));
});

// Serve admin panel at /admin
app.use("/admin", express.static(path.join(__dirname, "adminpanel", "dist")));
app.get("/admin/*", (req, res) => {
  res.sendFile(path.join(__dirname, "adminpanel", "dist", "index.html"));
});

// Simple API health route
app.get("/api", (req, res) => {
  res.send("API Working ✅");
});

// Start server
app.listen(port, () => console.log("✅ Server started on PORT:", port));

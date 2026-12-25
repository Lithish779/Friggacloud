import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import { Server } from "socket.io";
import http from "http";

// Config & Utils
import { getAllowedOrigins } from "./config/cors.js";
import { isValidRoomId } from "./utils/sanitize.js";

// Routes
import authRoutes from "./routes/auth.js";
import productRoutes from "./routes/productRoutes.js";
import productsRoutes from "./routes/Products11.js";
import productUpload from "./routes/productUpload.js";
import addressRoutes from "./routes/addressRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import couponRoutes from "./routes/couponRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";

import Message from "./models/Message.js";

const allowedOrigins = getAllowedOrigins();
const corsOptions = {
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
};

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Socket.io logic
io.on("connection", (socket) => {
  console.log("⚡ User Connected:", socket.id);

  socket.on("join_room", (room) => {
    if (!isValidRoomId(room)) return;
    socket.join(room);
    console.log(`👤 User joined room: ${room}`);
  });

  socket.on("send_message", async (data) => {
    const { sender, receiver, message, senderName, isAdmin, room } = data || {};
    if (!isValidRoomId(room) || typeof message !== "string" || !message.trim()) {
      return;
    }

    try {
      const newMessage = new Message({
        sender,
        receiver,
        senderName,
        message: message.trim(),
        isAdmin: Boolean(isAdmin),
        room,
      });
      await newMessage.save();

      socket.to(room).emit("receive_message", newMessage);
      socket.to("admin").emit("receive_message", newMessage);
    } catch (err) {
      console.error("❌ Error saving message:", err.message);
    }
  });

  socket.on("disconnect", () => {
    console.log("👋 User Disconnected", socket.id);
  });
});

// Middleware
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "2mb" }));

// Database
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => {
    console.error("❌ MongoDB Connection Error:", err.message);
    process.exit(1);
  });

// Routes Registration
app.use("/auth", authRoutes);
app.use("/products", productRoutes);
app.use("/products", productsRoutes);
app.use("/coupons", couponRoutes);
app.use("/admin", productUpload);
app.use("/api/address", addressRoutes);
app.use("/api/admin", adminRoutes);
app.use("/orders", orderRoutes);
app.use("/wishlist", wishlistRoutes);
app.use("/payment", paymentRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/reviews", reviewRoutes);

// Get chat history for a room
app.get("/api/chat/:room", async (req, res) => {
  if (!isValidRoomId(req.params.room)) {
    return res.status(400).json({ message: "Invalid chat room identifier" });
  }

  try {
    const messages = await Message.find({ room: req.params.room }).sort({ timestamp: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: "Error fetching chat history" });
  }
});

// Health Checks
app.get("/", (req, res) => res.send("API running"));
app.get("/api/health", (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? "ok" : "degraded",
    uptime: Math.round(process.uptime()),
    database: dbReady ? "connected" : "disconnected",
  });
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("🔥 Server Error:", err.stack);
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }

  const isProd = process.env.NODE_ENV === "production";
  res.status(err.status || 500).json({
    message: isProd ? "Internal Server Error" : err.message || "Internal Server Error",
    ...(isProd ? {} : { stack: err.stack }),
  });
});

const PORT = process.env.PORT || 4002;
httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

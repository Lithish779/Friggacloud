import express from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import { escapeRegex } from "../utils/sanitize.js";

const router = express.Router();

/* ================= SMART SEARCH ================= */
router.get("/search", async (req, res) => {
  try {
    const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";

    if (!rawQuery) return res.json([]);

    const q = rawQuery.toLowerCase();
    const safeRegex = escapeRegex(rawQuery);

    const products = await Product.find({
      $or: [
        { name: { $regex: safeRegex, $options: "i" } },
        { category: { $regex: safeRegex, $options: "i" } },
        { tags: { $in: [q] } },
      ],
    })
      .limit(10)
      .select("name price image category");

    res.json(products);
  } catch (err) {
    res.status(500).json({ message: "Search failed" });
  }
});

/* ================= GET PRODUCT BY ID ================= */
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.json(product);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch product" });
  }
});

export default router;

import express from "express";
import multer from "multer";
import csv from "csv-parser";
import fs from "fs";
import Product from "../models/Product.js";
import { escapeRegex } from "../utils/sanitize.js";

const router = express.Router();

// STORAGE FOR CSV UPLOADS
const upload = multer({ dest: "uploads/" });

/* ------------------------------------------------
   GET ALL PRODUCTS / FILTER BY CATEGORY
------------------------------------------------ */
router.get("/", async (req, res) => {
  try {
    const { category } = req.query;
    const filter = {};

    if (typeof category === "string" && category.trim()) {
      filter.category = { $regex: new RegExp(`^${escapeRegex(category.trim())}$`, "i") };
    }

    const products = await Product.find(filter);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: "Failed to load products" });
  }
});

/* ------------------------------------------------
   BULK UPLOAD PRODUCTS FROM CSV
------------------------------------------------ */
router.post("/bulk-upload", upload.single("file"), async (req, res) => {
  if (!req.file?.path) {
    return res.status(400).json({ message: "CSV file is required" });
  }

  const filePath = req.file.path;
  const items = [];

  try {
    await new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .on("error", reject)
        .pipe(csv())
        .on("data", (row) => items.push(row))
        .on("error", reject)
        .on("end", resolve);
    });

    if (items.length === 0) {
      return res.status(400).json({ message: "CSV file contains no records" });
    }

    await Product.insertMany(items);

    res.json({
      message: "Products uploaded successfully",
      count: items.length,
    });
  } catch (err) {
    res.status(500).json({ message: "Bulk upload failed" });
  } finally {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
});

export default router;

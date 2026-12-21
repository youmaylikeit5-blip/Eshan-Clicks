require("dotenv").config();
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const Database = require("better-sqlite3");
const Razorpay = require("razorpay");

const app = express();
const PORT = process.env.PORT || 3000;
const uploadDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(uploadDir));

const db = new Database(path.join(__dirname, "contest.db"));
db.exec(`
CREATE TABLE IF NOT EXISTS entries (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 entry_code TEXT UNIQUE NOT NULL,
 name TEXT NOT NULL,
 instagram TEXT NOT NULL,
 title TEXT NOT NULL,
 description TEXT,
 photo TEXT NOT NULL,
 amount INTEGER NOT NULL DEFAULT 500,
 razorpay_order_id TEXT,
 razorpay_payment_id TEXT,
 payment_status TEXT NOT NULL DEFAULT 'pending',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);`);

const razorpayReady = process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET &&
 !process.env.RAZORPAY_KEY_ID.includes("replace") && !process.env.RAZORPAY_KEY_SECRET.includes("replace");
const razorpay = razorpayReady ? new Razorpay({
 key_id: process.env.RAZORPAY_KEY_ID,
 key_secret: process.env.RAZORPAY_KEY_SECRET
}) : null;

const storage = multer.diskStorage({
 destination: (_, __, cb) => cb(null, uploadDir),
 filename: (_, file, cb) => {
   const ext = path.extname(file.originalname).toLowerCase();
   cb(null, crypto.randomUUID() + ext);
 }
});
const upload = multer({
 storage,
 limits: { fileSize: 8 * 1024 * 1024 },
 fileFilter: (_, file, cb) => {
   if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) return cb(new Error("Only JPG, PNG or WebP images are allowed."));
   cb(null, true);
 }
});

function adminOnly(req, res, next) {
 const expected = process.env.ADMIN_PASSWORD;
 if (!expected || req.headers["x-admin-password"] !== expected) return res.status(401).json({ error: "Unauthorized" });
 next();
}

app.post("/api/entries", upload.single("photo"), async (req, res) => {
 try {
   const { name, instagram, title, description } = req.body;
   if (!name || !instagram || !title || !req.file) return res.status(400).json({ error: "Name, Instagram username, photo title and photo are required." });
   if (!razorpay) return res.status(503).json({ error: "Payment gateway is not configured yet. Add Razorpay keys to .env." });
   const entryCode = "EC-" + crypto.randomBytes(4).toString("hex").toUpperCase();
   const order = await razorpay.orders.create({
     amount: 500, currency: "INR", receipt: entryCode,
     notes: { entry_code: entryCode, instagram }
   });
   const result = db.prepare(`INSERT INTO entries
     (entry_code,name,instagram,title,description,photo,amount,razorpay_order_id)
     VALUES (?,?,?,?,?,?,?,?)`).run(
       entryCode, name.trim(), instagram.trim().replace(/^@/, ""), title.trim(),
       (description || "").trim(), req.file.filename, 500, order.id
     );
   res.json({ entryCode, orderId: order.id, amount: 500, keyId: process.env.RAZORPAY_KEY_ID });
 } catch (e) {
   res.status(500).json({ error: "Could not create payment order. " + e.message });
 }
});

app.post("/api/payment/verify", (req, res) => {
 const { razorpay_order_id, razorpay_payment_id, razorpay_signature, entryCode } = req.body;
 const entry = db.prepare("SELECT * FROM entries WHERE entry_code=? AND razorpay_order_id=?").get(entryCode, razorpay_order_id);
 if (!entry) return res.status(404).json({ error: "Entry not found." });
 const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
   .update(razorpay_order_id + "|" + razorpay_payment_id).digest("hex");
 if (!razorpay_signature || expected !== razorpay_signature) return res.status(400).json({ error: "Payment signature verification failed." });
 db.prepare("UPDATE entries SET payment_status='paid', razorpay_payment_id=? WHERE id=?").run(razorpay_payment_id, entry.id);
 res.json({ ok: true, entryCode });
});

app.get("/api/admin/entries", adminOnly, (req, res) => {
 const rows = db.prepare("SELECT * FROM entries ORDER BY created_at DESC").all();
 res.json(rows.map(r => ({ ...r, photoUrl: "/uploads/" + r.photo })));
});

app.post("/api/admin/mark-paid/:id", adminOnly, (req, res) => {
 db.prepare("UPDATE entries SET payment_status='paid' WHERE id=?").run(req.params.id);
 res.json({ ok: true });
});

app.get("/api/config", (_, res) => res.json({ paymentConfigured: !!razorpay, feeRupees: 5 }));
app.get("*", (_, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.use((err, req, res, next) => res.status(400).json({ error: err.message || "Upload failed." }));
app.listen(PORT, () => console.log(`Eshan Clicks running at http://localhost:${PORT}`));
/* Seeds (idempotent) a pre-VERIFIED demo account so signup/login works with
 * no SMTP and no OTP round-trip. Re-running it resets the password instead of
 * failing on the unique-email index.
 *
 *   node scripts/seed-demo-user.mjs
 *
 * Credentials come from .env (DEMO_EMAIL / DEMO_PASSWORD / DEMO_NAME) and fall
 * back to safe defaults.
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";

dotenv.config();

const email = (process.env.DEMO_EMAIL ?? "demo@codecity.local").toLowerCase().trim();
const password = process.env.DEMO_PASSWORD ?? "Demo@12345";
const name = process.env.DEMO_NAME ?? "Demo User";

if (password.length < 8) {
  console.error("DEMO_PASSWORD must be at least 8 characters long.");
  process.exit(1);
}

await mongoose.connect(
  process.env.MONGO_URI ?? "mongodb://127.0.0.1:27017/software-world"
);

const users = mongoose.connection.db.collection("users");
const passwordHash = await bcrypt.hash(password, 10);

const result = await users.updateOne(
  { email },
  {
    $set: {
      email,
      name,
      passwordHash,
      provider: "local",
      isVerified: true, // <-- the whole point: no OTP / no email needed
      avatarUrl: null,
      googleId: null,
      githubId: null,
      failedLoginAttempts: 0,
      lockUntil: null,
      refreshToken: null,
      updatedAt: new Date()
    },
    $setOnInsert: { createdAt: new Date() }
  },
  { upsert: true }
);

const user = await users.findOne({ email });

console.log("=== DEMO ACCOUNT READY ===");
console.log(`  email    : ${email}`);
console.log(`  password : ${password}`);
console.log(`  userId   : ${user._id}`);
console.log(`  verified : ${user.isVerified}`);
console.log(`  action   : ${result.upsertedCount ? "created" : "updated"}`);
console.log("");
console.log("Login:");
console.log(`  curl -X POST http://localhost:5000/api/v1/auth/login \\`);
console.log(`    -H "Content-Type: application/json" \\`);
console.log(`    -d '{"email":"${email}","password":"${password}"}'`);

await mongoose.disconnect();

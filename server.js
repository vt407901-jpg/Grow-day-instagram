
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

const REDIRECT_URI =
  "https://grow-day-instagram.onrender.com/auth/instagram/callback";

const pendingStates = new Map();

app.get("/", (req, res) => {
  res.send("Growday Instagram API is running!");
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", app: "Growday" });
});

// Start Instagram login through Meta Unified Login
app.get("/auth/instagram/start", (req, res) => {
  const { META_APP_ID, META_LOGIN_CONFIG_ID } = process.env;

  if (!META_APP_ID || !META_LOGIN_CONFIG_ID) {
    return res.status(500).send("Meta App ID or Configuration ID missing.");
  }

  const state = crypto.randomBytes(24).toString("hex");
  pendingStates.set(state, Date.now());

  const loginUrl = new URL("https://www.facebook.com/dialog/oauth");

  loginUrl.searchParams.set("client_id", META_APP_ID);
  loginUrl.searchParams.set("config_id", META_LOGIN_CONFIG_ID);
  loginUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  loginUrl.searchParams.set("response_type", "code");
  loginUrl.searchParams.set("state", state);
  loginUrl.searchParams.set("override_default_response_type", "true");

  res.redirect(loginUrl.toString());
});

// Meta sends the user back here
app.get("/auth/instagram/callback", async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      return res.status(400).send("Instagram login was cancelled or denied.");
    }

    if (!code || !state || !pendingStates.has(state)) {
      return res.status(400).send("Invalid login request. Please try again.");
    }

    const createdAt = pendingStates.get(state);
    pendingStates.delete(state);

    if (Date.now() - createdAt > 10 * 60 * 1000) {
      return res.status(400).send("Login request expired. Please try again.");
    }

    const { META_APP_ID, META_APP_SECRET } = process.env;

    if (!META_APP_ID || !META_APP_SECRET) {
      return res.status(500).send("Meta credentials are missing.");
    }

    const tokenUrl = new URL(
      "https://graph.facebook.com/v27.0/oauth/access_token"
    );

    tokenUrl.searchParams.set("client_id", META_APP_ID);
    tokenUrl.searchParams.set("client_secret", META_APP_SECRET);
    tokenUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    tokenUrl.searchParams.set("code", code);

    const response = await fetch(tokenUrl.toString());
    const data = await response.json();

    if (!response.ok || !data.access_token) {
      console.error("Meta token exchange failed:", data.error?.message || "Unknown error");
      return res.status(400).send("Instagram token exchange failed. Please try again.");
    }

    // Token is deliberately not displayed or logged.
    // Secure database storage will be added before customer connections.

    res.send("Growday Instagram login successful! Token exchange completed.");
  } catch (err) {
    console.error("Instagram callback error:", err.message);
    res.status(500).send("Something went wrong during Instagram login.");
  }
});

app.listen(PORT, () => {
  console.log(`Growday API running on port ${PORT}`);
});

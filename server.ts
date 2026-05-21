import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { Configuration, PlaidApi, PlaidEnvironments, Products, CountryCode } from "plaid";
import { Webhooks } from "@octokit/webhooks";
import dotenv from "dotenv";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import firebaseConfig from "./firebase-applet-config.json" with { type: "json" };

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const db = getFirestore(admin.app(), firebaseConfig.firestoreDatabaseId);

const PLAID_CLIENT_ID = process.env.PLAID_CLIENT_ID;
const PLAID_SECRET = process.env.PLAID_SECRET;
const PLAID_ENV = process.env.PLAID_ENV || "sandbox";

if (!PLAID_CLIENT_ID || !PLAID_SECRET) {
  console.error("CRITICAL: PLAID_CLIENT_ID or PLAID_SECRET is missing from environment variables.");
  console.error("Please set these in the AI Studio Settings menu.");
}

const PLAID_PRODUCTS = (process.env.PLAID_PRODUCTS || "auth,transactions")
  .split(/[\s,]+/)
  .filter(p => p.trim() !== "") as Products[];
const PLAID_COUNTRY_CODES = (process.env.PLAID_COUNTRY_CODES || "US")
  .split(/[\s,]+/)
  .filter(c => c.trim() !== "") as CountryCode[];

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "development_secret";
const webhooks = new Webhooks({ secret: WEBHOOK_SECRET });

const configuration = new Configuration({
  basePath: PlaidEnvironments[PLAID_ENV],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": PLAID_CLIENT_ID || "",
      "PLAID-SECRET": PLAID_SECRET || "",
    },
  },
});

const client = new PlaidApi(configuration);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({
    verify: (req: any, res, buf) => {
      req.rawBody = buf;
    }
  }));

  // API Routes
  app.post("/api/create_link_token", async (req, res) => {
    if (!PLAID_CLIENT_ID || !PLAID_SECRET) {
      return res.status(500).json({
        error_type: "INVALID_CONFIG",
        error_code: "MISSING_PLAID_CREDENTIALS",
        error_message: "Plaid Client ID or Secret is missing. Please configure them in the AI Studio Settings menu.",
      });
    }
    try {
      const configs: any = {
        user: { client_user_id: "user-id" },
        client_name: "Sovereign Bank Dashboard",
        products: PLAID_PRODUCTS,
        country_codes: PLAID_COUNTRY_CODES,
        language: "en",
      };
      const createTokenResponse = await client.linkTokenCreate(configs);
      res.json(createTokenResponse.data);
    } catch (error: any) {
      console.error("Error creating link token:", error.response?.data || error.message);
      res.status(500).json(error.response?.data || { error: error.message });
    }
  });

  app.post("/api/set_access_token", async (req, res) => {
    const { public_token, userId } = req.body;
    try {
      const tokenResponse = await client.itemPublicTokenExchange({
        public_token: public_token,
      });
      const accessToken = tokenResponse.data.access_token;
      const itemId = tokenResponse.data.item_id;

      // Store access token in Firestore (associated with user)
      if (userId) {
        await db.collection("users").doc(userId).set({
          plaidAccessToken: accessToken,
          plaidItemId: itemId,
        }, { merge: true });
      }

      res.json({ access_token: accessToken, item_id: itemId });
    } catch (error: any) {
      console.error("Error exchanging public token:", error.response?.data || error.message);
      res.status(500).json(error.response?.data || { error: error.message });
    }
  });

  app.post("/api/accounts", async (req, res) => {
    const { access_token, userId } = req.body;
    try {
      const accountsResponse = await client.accountsGet({
        access_token: access_token,
      });
      
      // Save accounts to Firestore
      if (userId) {
        const batch = db.batch();
        accountsResponse.data.accounts.forEach(account => {
          const accountRef = db.collection("accounts").doc(account.account_id);
          batch.set(accountRef, {
            ...account,
            userId,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });
        });
        await batch.commit();
      }

      res.json(accountsResponse.data);
    } catch (error: any) {
      console.error("Error fetching accounts:", error.response?.data || error.message);
      res.status(500).json(error.response?.data || { error: error.message });
    }
  });

  app.post("/api/transactions", async (req, res) => {
    const { access_token, userId } = req.body;
    try {
      const transactionsResponse = await client.transactionsSync({
        access_token: access_token,
      });
      
      // Save transactions to Firestore
      if (userId) {
        const batch = db.batch();
        transactionsResponse.data.added.forEach(transaction => {
          const transactionRef = db.collection("transactions").doc(transaction.transaction_id);
          batch.set(transactionRef, {
            ...transaction,
            userId,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });
        });
        await batch.commit();
      }

      res.json(transactionsResponse.data);
    } catch (error: any) {
      console.error("Error fetching transactions:", error.response?.data || error.message);
      res.status(500).json(error.response?.data || { error: error.message });
    }
  });

  // Webhook Endpoint
  app.post("/api/webhook", async (req: any, res) => {
    const signature = req.headers["x-hub-signature-256"] as string;
    
    if (!signature) {
      console.warn("Webhook received without signature");
      return res.status(401).json({ error: "Missing signature" });
    }

    try {
      const isValid = await webhooks.verify(
        req.rawBody.toString(),
        signature
      );

      if (!isValid) {
        console.warn("Webhook received with invalid signature");
        return res.status(401).json({ error: "Invalid signature" });
      }

      const payload = req.body;
      const webhookId = payload.webhook_id || payload.id || `webhook_${Date.now()}`;
      
      await db.collection("webhooks").doc(webhookId).set({
        id: webhookId,
        type: payload.webhook_type || payload.type || "UNKNOWN",
        payload: payload,
        timestamp: new Date().toISOString(),
        verified: true,
        source: "proxied_webhook"
      });
      
      console.log("Verified webhook received and saved:", webhookId);
      res.json({ status: "ok", verified: true });
    } catch (error) {
      console.error("Error processing verified webhook:", error);
      res.status(500).json({ error: "Failed to process webhook" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

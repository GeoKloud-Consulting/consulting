
import { Hono } from "hono";
import { cors } from "hono/cors";

const app = new Hono<{ Bindings: Env }>();

const PRICE = 275000;
const CURRENCY = "NGN";

type Product = "speed_boost" | "extra_lives";

function jsonError(message: string, status = 400) {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function randomId() {
  return crypto.randomUUID();
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return Array.from(new Uint8Array(digest), b =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function authenticate(
  c: { env: Env; req: { header: (name: string) => string | undefined } }
) {
  const header = c.req.header("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;

  const token = header.slice(7).trim();
  if (!token) return null;

  const tokenHash = await sha256(token);

  return await c.env.geospace_payments
    .prepare("SELECT id FROM players WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ id: string }>();
}

async function paystackVerify(env: Env, reference: string) {
  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      },
    }
  );

  if (!response.ok) return null;

  const result = await response.json() as any;
  if (!result.status || !result.data) return null;

  return result.data;
}

async function settlePurchase(
  env: Env,
  reference: string,
  transaction: any
) {
  if (
    transaction.status !== "success" ||
    transaction.amount !== PRICE ||
    transaction.currency !== CURRENCY ||
    transaction.reference !== reference ||
    transaction.id === undefined ||
    transaction.id === null
  ) {
    return false;
  }

  const db = env.geospace_payments;

  const purchase = await db.prepare(`
    SELECT player_id, product, status
    FROM purchases
    WHERE reference = ?
  `)
    .bind(reference)
    .first<{
      player_id: string;
      product: Product;
      status: string;
    }>();

  if (!purchase) return false;
  if (purchase.status === "paid") return true;
  if (purchase.status !== "pending") return false;

  const creditColumn =
    purchase.product === "extra_lives"
      ? "extra_lives"
      : "speed_boosts";

  const credit = db.prepare(`
    UPDATE entitlements
    SET
      ${creditColumn} = ${creditColumn} + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE player_id = ?
      AND EXISTS (
        SELECT 1
        FROM purchases
        WHERE reference = ?
          AND status = 'pending'
      )
  `).bind(purchase.player_id, reference);

  const markPaid = db.prepare(`
    UPDATE purchases
    SET
      status = 'paid',
      paystack_transaction_id = ?,
      paid_at = CURRENT_TIMESTAMP
    WHERE reference = ?
      AND status = 'pending'
      AND EXISTS (
        SELECT 1
        FROM entitlements
        WHERE player_id = ?
      )
  `).bind(String(transaction.id), reference, purchase.player_id);

  const results = await db.batch([credit, markPaid]);

  return (results[1]?.meta.changes ?? 0) === 1;
}

const allowedOrigins = [
  "https://geokloudconsulting.com",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
];

app.use(
  "*",
  cors({
    origin: origin =>
      allowedOrigins.includes(origin) ? origin : "",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

app.get("/", c => c.json({
  service: "GeoSpace Defender Payments API",
  status: "online",
}));

app.get("/health", c => c.json({
  success: true,
  service: "geospace-api",
}));

// Register an anonymous player.
app.post("/api/player/register", async c => {
  const token = randomToken();
  const playerId = randomId();
  const tokenHash = await sha256(token);
  const db = c.env.geospace_payments;

  await db.batch([
    db.prepare(
      "INSERT INTO players (id, token_hash) VALUES (?, ?)"
    ).bind(playerId, tokenHash),

    db.prepare(
      "INSERT INTO entitlements (player_id) VALUES (?)"
    ).bind(playerId),

    db.prepare(
      "INSERT INTO game_state (player_id) VALUES (?)"
    ).bind(playerId),
  ]);

  return c.json({
    success: true,
    player_token: token,
    player_id: playerId,
  });
});

// Initialize a fixed-price Paystack transaction.
app.post("/api/payments/initialize", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return jsonError("Invalid JSON body");
  }

  const product = body.product as Product;

  if (!["speed_boost", "extra_lives"].includes(product)) {
    return jsonError("Invalid product");
  }

  const reference = `GS${crypto.randomUUID().replace(/-/g, "")}`;

  await c.env.geospace_payments
    .prepare(
      `INSERT INTO purchases
       (id, reference, player_id, product, amount_subunits, currency)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId(),
      reference,
      player.id,
      product,
      PRICE,
      CURRENCY
    )
    .run();

  // No customer email is collected. This is a generated address.
  const generatedEmail = `player-${player.id}@geokloudconsulting.com`;

  try {
    const response = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${c.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: generatedEmail,
          amount: PRICE,
          currency: CURRENCY,
          reference,
          callback_url: `${
  [
    "https://geokloudconsulting.com",
    "http://127.0.0.1:5500",
    "http://localhost:5500",
  ].includes(c.req.header("Origin") || "")
    ? c.req.header("Origin")
    : c.env.APP_ORIGIN
}/geospace/`,
          metadata: {
            player_id: player.id,
            product,
            game: "GeoSpace Defender",
          },
        }),
      }
    );

const result = await response.json() as any;

console.log("Paystack initialization response:", {
  http_status: response.status,
  status: result.status,
  message: result.message,
  error: result.data?.message,
});

if (!response.ok || !result.status || !result.data?.authorization_url) {
      await c.env.geospace_payments
        .prepare("UPDATE purchases SET status = 'failed' WHERE reference = ?")
        .bind(reference)
        .run();

      return jsonError("Unable to initialize payment", 502);
    }

    return c.json({
      success: true,
      authorization_url: result.data.authorization_url,
      reference,
    });
  } catch {
    await c.env.geospace_payments
      .prepare("UPDATE purchases SET status = 'failed' WHERE reference = ?")
      .bind(reference)
      .run();

    return jsonError("Payment service unavailable", 502);
  }
});

// Verify a transaction for the authenticated player.
app.get("/api/payments/verify/:reference", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  const reference = c.req.param("reference");

  const purchase = await c.env.geospace_payments
    .prepare(
      "SELECT player_id, status FROM purchases WHERE reference = ?"
    )
    .bind(reference)
    .first<{ player_id: string; status: string }>();

  if (!purchase || purchase.player_id !== player.id) {
    return jsonError("Purchase not found", 404);
  }

  if (purchase.status === "paid") {
    return c.json({ success: true, status: "paid" });
  }

  const transaction = await paystackVerify(c.env, reference);

  if (!transaction) {
    return jsonError("Unable to verify payment", 502);
  }

  const settled = await settlePurchase(c.env, reference, transaction);

  return c.json({
    success: settled,
    status: settled ? "paid" : "pending",
  });
});

// Validate Paystack webhook signatures.
async function verifyWebhookSignature(
  rawBody: string,
  request: Request,
  env: Env
) {
  const encoder = new TextEncoder();

  async function hmac(secret: string, message: string) {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"]
    );

    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(message)
    );

    return Array.from(new Uint8Array(signature), b =>
      b.toString(16).padStart(2, "0")
    ).join("");
  }

  function equalHex(a: string, b: string) {
    if (!/^[0-9a-f]{128}$/i.test(a) || !/^[0-9a-f]{128}$/i.test(b)) {
      return false;
    }

    let difference = 0;
    for (let i = 0; i < 128; i++) {
      difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return difference === 0;
  }

  // Modern Paystack webhook signing-secret format.
  const modernHeader = request.headers.get("Paystack-Signature");

  if (modernHeader !== null) {
    if (!env.PAYSTACK_WEBHOOK_SECRET) return false;

    const parts = modernHeader.split(",").map(p => p.trim());

    const timestamps = parts
      .filter(p => p.startsWith("t="))
      .map(p => p.slice(2));

  const timestampValue = timestamps[0];

if (
  timestamps.length !== 1 ||
  timestampValue === undefined ||
  !/^\d+$/.test(timestampValue)
) {
  return false;
}

 const timestamp = Number(timestampValue);

    if (
      !Number.isSafeInteger(timestamp) ||
      Math.abs(Date.now() / 1000 - timestamp) > 300
    ) {
      return false;
    }

    const signatures = parts
      .filter(p => p.startsWith("v1="))
      .map(p => {
        const value = p.slice(3);
        const separator = value.indexOf(":");

        if (separator === -1) return "";

        const keyId = value.slice(0, separator);
        const signature = value.slice(separator + 1);

        if (!keyId.startsWith("whk_")) return "";
        if (!/^[0-9a-f]{128}$/.test(signature)) return "";

        return signature;
      })
      .filter(Boolean);

    if (signatures.length === 0) return false;

    const expected = await hmac(
      env.PAYSTACK_WEBHOOK_SECRET,
      `${timestamp}.${rawBody}`
    );

    return signatures.some(signature =>
      equalHex(signature, expected)
    );
  }

  // Legacy verification, only when the modern header is absent.
  const legacyHeader = request.headers.get("x-paystack-signature");

  if (legacyHeader !== null) {
    const expected = await hmac(env.PAYSTACK_SECRET_KEY, rawBody);
    return equalHex(legacyHeader, expected);
  }

  return false;
}

app.post("/api/payments/webhook", async c => {
  const rawBody = await c.req.text();

  const valid = await verifyWebhookSignature(
    rawBody,
    c.req.raw,
    c.env
  );

  if (!valid) return jsonError("Invalid webhook signature", 401);

  let event: any;

  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonError("Invalid webhook payload");
  }

  if (event.event !== "charge.success" || !event.data?.reference) {
    return c.json({ received: true });
  }

  const reference = String(event.data.reference);
  const transaction = await paystackVerify(c.env, reference);

  if (!transaction) {
    return jsonError("Transaction verification failed", 502);
  }

  await settlePurchase(c.env, reference, transaction);

  return c.json({ received: true });
});

// Start a new mission and transfer banked lives into it.
app.post("/api/game/start", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  const state = await c.env.geospace_payments
    .prepare(`
      UPDATE game_state
      SET
        current_lives = 3 + banked_lives,
        banked_lives = 0,
        game_status = 'active',
        game_active = 1,
        score = 0,
        level = 1,
        threats = 0,
        speed_boost_expires_at = CASE
  WHEN speed_boost_remaining_seconds > 0
  THEN unixepoch() + speed_boost_remaining_seconds
  ELSE 0
END,
speed_boost_remaining_seconds = 0,
        updated_at = CURRENT_TIMESTAMP
      WHERE player_id = ?
      RETURNING
        current_lives,
        banked_lives,
        game_status,
        score,
        level,
        threats,
        CASE
          WHEN speed_boost_expires_at > unixepoch()
          THEN speed_boost_expires_at - unixepoch()
          ELSE 0
        END AS speed_boost_remaining
    `)
    .bind(player.id)
    .first();

  if (!state) {
    return jsonError("Game state not found", 404);
  }

  return c.json({
    success: true,
    message: "New mission started",
    game_state: state,
  });
});

// Retrieve the player's persistent game state.
app.get("/api/game/state", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  const state = await c.env.geospace_payments
    .prepare(
      `SELECT
         banked_lives,
         current_lives,
         game_status,
         score,
         level,
         threats,
         speed_boost_expires_at,
         speed_boost_remaining_seconds,
         CASE
           WHEN game_status = 'active'
           THEN MAX(0, speed_boost_expires_at - unixepoch())
           ELSE speed_boost_remaining_seconds
         END AS speed_boost_remaining
       FROM game_state
       WHERE player_id = ?`
    )
    .bind(player.id)
    .first();

  if (!state) {
    return jsonError("Game state not found", 404);
  }

  return c.json({
    success: true,
    game_state: state,
  });
});

// Save the player's persistent game progress.
app.post("/api/game/state", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  let body: any;

  try {
    body = await c.req.json();
  } catch {
    return jsonError("Invalid request body");
  }

  const validStatuses = ["idle", "active", "paused", "game_over"];

  if (
    !body ||
    !validStatuses.includes(body.game_status) ||
    !Number.isSafeInteger(body.current_lives) ||
    body.current_lives < 0 ||
    body.current_lives > 1000 ||
    !Number.isSafeInteger(body.score) ||
    body.score < 0 ||
    !Number.isSafeInteger(body.level) ||
    body.level < 1 ||
    !Number.isSafeInteger(body.threats) ||
    body.threats < 0 ||
    !Number.isSafeInteger(body.speed_boost_remaining_seconds) ||
    body.speed_boost_remaining_seconds < 0 ||
    body.speed_boost_remaining_seconds > 86400
  ) {
    return jsonError("Invalid game state");
  }

  const result = await c.env.geospace_payments
    .prepare(`
      UPDATE game_state
      SET
        current_lives = ?,
        game_status = ?,
        game_active = CASE WHEN ? = 'active' THEN 1 ELSE 0 END,
        score = ?,
        level = ?,
        threats = ?,
        speed_boost_remaining_seconds = ?,
        speed_boost_expires_at = CASE
          WHEN ? = 'active' AND ? > 0
          THEN unixepoch() + ?
          ELSE 0
        END,
        updated_at = CURRENT_TIMESTAMP
      WHERE player_id = ?
    `)
    .bind(
      body.current_lives,
      body.game_status,
      body.game_status,
      body.score,
      body.level,
      body.threats,
      body.speed_boost_remaining_seconds,
      body.game_status,
      body.speed_boost_remaining_seconds,
      body.speed_boost_remaining_seconds,
      player.id
    )
    .run();

  if ((result.meta.changes ?? 0) !== 1) {
    return jsonError("Game state not found", 404);
  }

  return c.json({
    success: true,
    message: "Game progress saved",
  });
});

// Check the player's available paid upgrades.
app.get("/api/entitlements", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  const entitlements = await c.env.geospace_payments
    .prepare(
      `SELECT extra_lives, speed_boosts
       FROM entitlements WHERE player_id = ?`
    )
    .bind(player.id)
    .first();

  return c.json({
    success: true,
    entitlements: entitlements || {
      extra_lives: 0,
      speed_boosts: 0,
    },
  });
});

// Consume one extra-lives credit and bank 10 persistent lives.
app.post("/api/entitlements/claim-extra-lives", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  const result = await c.env.geospace_payments
    .prepare(`
      UPDATE entitlements
      SET
        extra_lives = extra_lives - 1,
        updated_at = CURRENT_TIMESTAMP
      WHERE player_id = ?
        AND extra_lives > 0
      RETURNING extra_lives
    `)
    .bind(player.id)
    .first<{ extra_lives: number }>();

  if (!result) {
    return jsonError("No extra-lives credits available", 409);
  }

  const state = await c.env.geospace_payments
    .prepare(`
      SELECT banked_lives
      FROM game_state
      WHERE player_id = ?
    `)
    .bind(player.id)
    .first<{ banked_lives: number }>();

  return c.json({
    success: true,
    lives_granted: 10,
    banked_lives: state?.banked_lives ?? 0,
    remaining_credits: result.extra_lives,
  });
});

// Consume one speed-boost credit and persist its 120-second duration.
app.post("/api/entitlements/activate-speed-boost", async c => {
  const player = await authenticate(c);
  if (!player) return jsonError("Unauthorized", 401);

  const result = await c.env.geospace_payments
    .prepare(`
      UPDATE entitlements
      SET
        speed_boosts = speed_boosts - 1,
        updated_at = CURRENT_TIMESTAMP
      WHERE player_id = ?
        AND speed_boosts > 0
      RETURNING speed_boosts
    `)
    .bind(player.id)
    .first<{ speed_boosts: number }>();

  if (!result) {
    return jsonError("No speed-boost credits available", 409);
  }

  const state = await c.env.geospace_payments
    .prepare(`
      SELECT
        speed_boost_remaining_seconds,
        speed_boost_expires_at,
        game_status
      FROM game_state
      WHERE player_id = ?
    `)
    .bind(player.id)
    .first<{
      speed_boost_remaining_seconds: number;
      speed_boost_expires_at: number;
      game_status: string;
    }>();

  return c.json({
    success: true,
    speed_multiplier: 2,
    duration_seconds: 120,
    remaining_seconds: state?.speed_boost_remaining_seconds ?? 0,
    game_status: state?.game_status ?? "idle",
    remaining_credits: result.speed_boosts,
  });
});

export default app;

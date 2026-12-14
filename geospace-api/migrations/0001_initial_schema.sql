CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchases (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    player_id TEXT NOT NULL,
    product TEXT NOT NULL CHECK (
        product IN ('speed_boost', 'extra_lives')
    ),
    amount_subunits INTEGER NOT NULL CHECK (amount_subunits = 200),
    currency TEXT NOT NULL CHECK (currency = 'USD'),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'paid', 'failed')
    ),
    paystack_transaction_id TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at TEXT,
    FOREIGN KEY (player_id) REFERENCES players(id)
);

CREATE TABLE IF NOT EXISTS entitlements (
    player_id TEXT PRIMARY KEY,
    extra_lives INTEGER NOT NULL DEFAULT 0 CHECK (extra_lives >= 0),
    speed_boosts INTEGER NOT NULL DEFAULT 0 CHECK (speed_boosts >= 0),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (player_id) REFERENCES players(id)
);

CREATE TABLE IF NOT EXISTS webhook_events (
    event_key TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_purchases_player
ON purchases(player_id);

CREATE INDEX IF NOT EXISTS idx_purchases_status
ON purchases(status);

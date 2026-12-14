CREATE TABLE purchases_new (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    player_id TEXT NOT NULL,
    product TEXT NOT NULL CHECK (
        product IN ('speed_boost', 'extra_lives')
    ),
    amount_subunits INTEGER NOT NULL CHECK (
        (currency = 'NGN' AND amount_subunits = 275000)
        OR
        (currency = 'USD' AND amount_subunits = 200)
    ),
    currency TEXT NOT NULL CHECK (currency IN ('NGN', 'USD')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'paid', 'failed')
    ),
    paystack_transaction_id TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at TEXT,
    FOREIGN KEY (player_id) REFERENCES players(id)
);

INSERT INTO purchases_new
SELECT * FROM purchases;

DROP TABLE purchases;

ALTER TABLE purchases_new RENAME TO purchases;

CREATE INDEX idx_purchases_player ON purchases(player_id);
CREATE INDEX idx_purchases_status ON purchases(status);

CREATE TABLE IF NOT EXISTS game_state (
    player_id TEXT PRIMARY KEY,

    banked_lives INTEGER NOT NULL DEFAULT 0
        CHECK (banked_lives >= 0),

    current_lives INTEGER NOT NULL DEFAULT 3
        CHECK (current_lives >= 0),

    game_active INTEGER NOT NULL DEFAULT 0
        CHECK (game_active IN (0, 1)),

    score INTEGER NOT NULL DEFAULT 0
        CHECK (score >= 0),

    level INTEGER NOT NULL DEFAULT 1
        CHECK (level >= 1),

    threats INTEGER NOT NULL DEFAULT 0
        CHECK (threats >= 0),

    speed_boost_expires_at INTEGER NOT NULL DEFAULT 0,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (player_id) REFERENCES players(id)
);

CREATE INDEX IF NOT EXISTS idx_game_state_updated
ON game_state(updated_at);

INSERT OR IGNORE INTO game_state (player_id)
SELECT id FROM players;
ALTER TABLE game_state
ADD COLUMN game_status TEXT NOT NULL DEFAULT 'idle'
CHECK (game_status IN ('idle', 'active', 'paused', 'game_over'));

ALTER TABLE game_state
ADD COLUMN speed_boost_remaining_seconds INTEGER NOT NULL DEFAULT 0
CHECK (speed_boost_remaining_seconds >= 0);

UPDATE game_state
SET game_status = CASE
    WHEN game_active = 1 THEN 'active'
    ELSE 'idle'
END;
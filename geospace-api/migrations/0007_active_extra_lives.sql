DROP TRIGGER IF EXISTS trg_extra_lives_claim;

CREATE TRIGGER trg_extra_lives_claim
AFTER UPDATE OF extra_lives ON entitlements
WHEN NEW.extra_lives < OLD.extra_lives
BEGIN
    UPDATE game_state
    SET
        current_lives = CASE
            WHEN game_status IN ('active', 'paused')
            THEN current_lives +
                ((OLD.extra_lives - NEW.extra_lives) * 10)
            ELSE current_lives
        END,

        banked_lives = CASE
            WHEN game_status IN ('active', 'paused')
            THEN banked_lives
            ELSE banked_lives +
                ((OLD.extra_lives - NEW.extra_lives) * 10)
        END,

        updated_at = CURRENT_TIMESTAMP
    WHERE player_id = NEW.player_id;
END;

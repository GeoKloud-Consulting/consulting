CREATE TRIGGER IF NOT EXISTS trg_extra_lives_claim
AFTER UPDATE OF extra_lives ON entitlements
WHEN NEW.extra_lives < OLD.extra_lives
BEGIN
    UPDATE game_state
    SET
        banked_lives = banked_lives +
            ((OLD.extra_lives - NEW.extra_lives) * 10),
        updated_at = CURRENT_TIMESTAMP
    WHERE player_id = NEW.player_id;
END;
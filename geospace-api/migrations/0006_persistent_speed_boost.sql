CREATE TRIGGER IF NOT EXISTS trg_speed_boost_activation
AFTER UPDATE OF speed_boosts ON entitlements
WHEN NEW.speed_boosts < OLD.speed_boosts
BEGIN
    UPDATE game_state
    SET
        speed_boost_remaining_seconds =
            CASE
                WHEN game_status = 'active'
                     AND speed_boost_expires_at > unixepoch()
                THEN speed_boost_expires_at - unixepoch() + 120
                ELSE speed_boost_remaining_seconds + 120
            END,

        speed_boost_expires_at =
            CASE
                WHEN game_status = 'active'
                THEN
                    unixepoch() +
                    CASE
                        WHEN speed_boost_expires_at > unixepoch()
                        THEN speed_boost_expires_at - unixepoch() + 120
                        ELSE speed_boost_remaining_seconds + 120
                    END
                ELSE 0
            END,

        updated_at = CURRENT_TIMESTAMP
    WHERE player_id = NEW.player_id;
END;
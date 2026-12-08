-- Atomic One-Time Nonce Replay Lock
-- KEYS[1] = nonce key (e.g., nonce:<deviceId>:<nonce>)
-- ARGV[1] = TTL in milliseconds (e.g., 60000)
-- Returns: 1 if accepted (fresh nonce), 0 if replay detected

local result = redis.call("SET", KEYS[1], "1", "NX", "PX", tonumber(ARGV[1]))
if result then
    return 1
end
return 0

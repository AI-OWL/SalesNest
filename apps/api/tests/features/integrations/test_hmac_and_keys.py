"""Pure-function checks for webhook HMAC and MCP key hashing."""

import hashlib
import hmac

from app.features.integrations.service import _hash_key


def test_mcp_key_hash_is_sha256_hex():
    digest = _hash_key("sn_mcp_example")
    assert digest == hashlib.sha256(b"sn_mcp_example").hexdigest()
    assert len(digest) == 64


def test_webhook_hmac_compare():
    secret = b"test-secret"
    body = b'{"id":"evt_1","type":"deal.updated"}'
    good = hmac.new(secret, body, hashlib.sha256).hexdigest()
    bad = hmac.new(secret, b"tampered", hashlib.sha256).hexdigest()
    assert hmac.compare_digest(good, good)
    assert not hmac.compare_digest(good, bad)

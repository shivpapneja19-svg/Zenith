# backend/limiter.py
from slowapi import Limiter
from slowapi.util import get_ipaddr

# get_ipaddr (not get_remote_address) reads X-Forwarded-For when present —
# behind Railway's proxy, request.client.host is the proxy's own IP for
# every request, which would put all users in one shared rate-limit bucket.
limiter = Limiter(key_func=get_ipaddr, default_limits=["200/minute"])

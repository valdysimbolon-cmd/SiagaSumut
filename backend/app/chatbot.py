import asyncio
import time
from collections import deque
from typing import Callable


class AssistantRateLimiter:
    def __init__(
        self,
        limit: int = 8,
        window_seconds: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.limit = limit
        self.window_seconds = window_seconds
        self.clock = clock
        self._requests: dict[str, deque[float]] = {}
        self._lock = asyncio.Lock()

    async def check(self, key: str) -> float | None:
        now = self.clock()
        cutoff = now - self.window_seconds
        async with self._lock:
            requests = self._requests.setdefault(key, deque())
            while requests and requests[0] <= cutoff:
                requests.popleft()
            if len(requests) >= self.limit:
                return max(0.0, requests[0] + self.window_seconds - now)
            requests.append(now)
            for stale_key in [
                candidate
                for candidate, timestamps in self._requests.items()
                if not timestamps or timestamps[-1] <= cutoff
            ]:
                self._requests.pop(stale_key, None)
            return None


assistant_rate_limiter = AssistantRateLimiter()
MAX_ASSISTANT_QUESTION_LENGTH = 1000
ASSISTANT_REFERENCES = [
    {"label": "Peta risiko SiagaSumut", "href": "/"},
    {"label": "Panduan mitigasi", "href": "/panduan"},
    {"label": "Metode dan batasan", "href": "/metode#formula-v1"},
    {"label": "BPBD Sumatera Utara", "href": "https://bpbd.sumutprov.go.id/"},
    {"label": "BMKG", "href": "https://www.bmkg.go.id/"},
]

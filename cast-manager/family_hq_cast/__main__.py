"""Run: python -m family_hq_cast  (reads FHQ_* settings from the environment and ../.env)."""

import uvicorn

from .api import create_default_app
from .config import Settings


def main() -> None:
    settings = Settings()
    settings.check_bind()
    uvicorn.run(
        create_default_app(),
        host=settings.bind_host,
        port=settings.bind_port,
        log_level="info",
        access_log=False,  # request paths include device ids; keep logs minimal
    )


if __name__ == "__main__":
    main()

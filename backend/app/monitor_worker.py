"""Keep the documented python -m app.monitor_worker entry point stable."""

from app.monitoring.worker import main

if __name__ == "__main__":
    main()

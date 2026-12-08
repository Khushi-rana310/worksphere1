import argparse
from datetime import datetime
import sys

from .pipeline import InputError, run_pipeline


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Stream WorkSphere task activity analytics")
    parser.add_argument("--input", required=True)
    parser.add_argument("--format", choices=["csv", "jsonl"])
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--now", required=True)
    args = parser.parse_args(argv)
    try:
        now = datetime.fromisoformat(args.now)
        summary = run_pipeline(args.input, args.out_dir, now, args.format)
    except (InputError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    print(f"Read {summary['rows_read']} rows: {summary['valid_rows']} valid, {summary['rejected_rows']} rejected")
    print(f"Wrote reports to {args.out_dir}")
    return 0


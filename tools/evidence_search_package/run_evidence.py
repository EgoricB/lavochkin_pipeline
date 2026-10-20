"""Compatibility entry point for the integrated evidence-search package."""

from pathlib import Path
import sys


def main():
    project_root = Path(__file__).resolve().parents[2]
    source_root = project_root / "src"

    if not (
        source_root
        / "lavochkin_pipeline"
        / "research"
        / "evidence_search"
        / "__main__.py"
    ).is_file():
        raise SystemExit(
            f"Integrated evidence-search package not found in {source_root}"
        )

    sys.path.insert(0, str(source_root))

    from lavochkin_pipeline.research.evidence_search.cli import (
        main as evidence_main,
    )

    evidence_main()


if __name__ == "__main__":
    main()
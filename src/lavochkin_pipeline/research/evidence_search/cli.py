"""Command-line interface for evidence retrieval and report verification."""

import argparse
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import json
from pathlib import Path
import time
import uuid

import numpy as np

from .core import (
    BM25,
    Index,
    context_groups,
    ranking_metrics,
    retrieve,
    select,
)
from .report import publish, verify_report


def search(
    index,
    bm25,
    queries,
    mission,
    mode,
    candidates,
    top_k,
    device,
    batch_size,
):
    from . import models

    vectors = (
        models.encode(index.config, queries, device)
        if mode != "lexical"
        else None
    )

    rows, rrf, diagnostics = retrieve(
        index,
        bm25,
        queries,
        vectors,
        candidates,
        mission,
        mode,
    )

    if not rows:
        return [], [], {}, {}, []

    if mode == "hybrid-rerank":
        expanded = sorted(
            {
                neighbor
                for row in rows
                for neighbor in index.neighbors(row)
            }
        )

        reranker = models.Reranker(device)

        try:
            scores, spans = reranker.score(
                queries[0],
                index,
                expanded,
                batch_size,
            )

            window_log = list(reranker.parent_window_scores)

        finally:
            reranker.close()
            del reranker

        ordered = sorted(
            scores,
            key=lambda row: (-scores[row], row),
        )

        windows_by_segment = {}

        for window in window_log:
            for segment_id in window["segment_ids"]:
                windows_by_segment.setdefault(
                    segment_id,
                    [],
                ).append(window)

        for row in ordered:
            segment_id = index.records[row]["segment_id"]

            diagnostics.setdefault(row, {}).update(
                {
                    "score_scope": "parent_fragment",
                    "parent_rerank_windows": (
                        windows_by_segment.get(segment_id, [])
                    ),
                }
            )

    else:
        ordered = rows
        scores = rrf
        spans = {}

    anchors = select(
        index,
        ordered,
        limit=top_k,
    )

    groups = context_groups(index, anchors)

    ranking = [
        {
            "segment_id": index.records[row]["segment_id"],
            "vector_row": row,
            "score": scores[row],
            **diagnostics.get(row, {}),
        }
        for row in ordered
    ]

    return anchors, groups, scores, spans, ranking


def build_parser():
    parser = argparse.ArgumentParser(
        description=(
            "Offline evidence retrieval with auditable literal citations"
        )
    )

    commands = parser.add_subparsers(
        dest="command",
        required=True,
    )

    search_parser = commands.add_parser("search")

    search_parser.add_argument(
        "--index",
        type=Path,
        required=True,
    )
    search_parser.add_argument(
        "--query",
        required=True,
    )
    search_parser.add_argument(
        "--query-variant",
        action="append",
        default=[],
    )
    search_parser.add_argument(
        "--query-id",
        default="query",
    )
    search_parser.add_argument("--mission")
    search_parser.add_argument(
        "--candidates",
        type=int,
        default=120,
    )
    search_parser.add_argument(
        "--top-k",
        type=int,
        default=6,
        help=(
            "Maximum number of selected parent fragments; "
            "the number of cited segments may be larger"
        ),
    )
    search_parser.add_argument(
        "--batch-size",
        type=int,
        default=2,
    )
    search_parser.add_argument(
        "--mode",
        choices=[
            "dense",
            "lexical",
            "hybrid",
            "hybrid-rerank",
        ],
        default="hybrid-rerank",
    )
    search_parser.add_argument(
        "--device",
        choices=["auto", "cuda", "cpu"],
        default="auto",
    )
    search_parser.add_argument(
        "--output-root",
        type=Path,
        default=Path("data/research/verified-search"),
    )
    search_parser.add_argument(
        "--open-report",
        action="store_true",
    )

    verify_parser = commands.add_parser("verify")

    verify_parser.add_argument(
        "--report-dir",
        type=Path,
        required=True,
    )
    verify_parser.add_argument(
        "--index",
        type=Path,
    )

    evaluate_parser = commands.add_parser("evaluate")

    evaluate_parser.add_argument(
        "--runs",
        type=Path,
        required=True,
    )
    evaluate_parser.add_argument(
        "--qrels",
        type=Path,
        required=True,
    )
    evaluate_parser.add_argument(
        "--output",
        type=Path,
        required=True,
    )
    evaluate_parser.add_argument(
        "--k",
        type=int,
        default=10,
    )

    return parser


def evaluate(args):
    runs = json.loads(
        args.runs.read_text(encoding="utf-8-sig")
    )
    qrels = json.loads(
        args.qrels.read_text(encoding="utf-8-sig")
    )

    if args.k < 1:
        raise ValueError("k must be positive")

    values = {
        query_id: ranking_metrics(
            runs.get(query_id, []),
            judgments,
            args.k,
        )
        for query_id, judgments in qrels.items()
    }

    if not values:
        raise ValueError("No judgments")

    metric_names = [
        "recall",
        "precision",
        "mrr",
        "ndcg",
    ]

    result = {
        "k": args.k,
        "queries": values,
        "macro": {
            name: float(
                np.mean(
                    [
                        metrics[name]
                        for metrics in values.values()
                    ]
                )
            )
            for name in metric_names
        },
        "warning": (
            "Metrics evaluate segment rankings, not parent rankings "
            "or generated answers. Results depend on completeness "
            "of human judgments; no semantic citation verification "
            "is performed."
        ),
    }

    args.output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with args.output.open("x", encoding="utf-8") as stream:
        json.dump(
            result,
            stream,
            ensure_ascii=False,
            indent=2,
        )

    print(
        json.dumps(
            result["macro"],
            indent=2,
        )
    )


def package_versions():
    names = [
        "numpy",
        "torch",
        "transformers",
        "sentence-transformers",
        "huggingface-hub",
    ]

    versions = {}

    for name in names:
        try:
            versions[name] = importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            versions[name] = None

    return versions


def run_search(args):
    if (
        min(
            args.candidates,
            args.top_k,
            args.batch_size,
        ) < 1
        or args.candidates < args.top_k
    ):
        raise ValueError(
            "Limits must be positive and candidates >= top-k"
        )

    queries = list(
        dict.fromkeys(
            query.strip()
            for query in [args.query] + args.query_variant
        )
    )

    if any(not query for query in queries):
        raise ValueError("Empty query")

    started = time.perf_counter()

    print("Verifying index...", flush=True)
    index = Index(args.index)

    print("Building lexical index...", flush=True)
    lexical = BM25(index.records)

    from .models import REVISION, device_name

    device = device_name(args.device)

    print(
        f"Searching in mode {args.mode} on {device}...",
        flush=True,
    )

    anchors, groups, scores, spans, ranking = search(
        index=index,
        bm25=lexical,
        queries=queries,
        mission=args.mission,
        mode=args.mode,
        candidates=args.candidates,
        top_k=args.top_k,
        device=device,
        batch_size=args.batch_size,
    )

    settings = {
        key: str(value) if isinstance(value, Path) else value
        for key, value in vars(args).items()
    }

    settings.update(
        {
            "resolved_device": device,
            "reranker_revision": REVISION,
            "elapsed_seconds_before_export": (
                time.perf_counter() - started
            ),
            "context_policy": (
                "Adjacent stored-order segments; "
                "no global coordinate inference"
            ),
            "selection_unit": (
                "source_id + parent_fragment_id"
            ),
            "top_k_unit": "parent_fragments",
            "reranker_score_scope": (
                "parent_fragment"
                if args.mode == "hybrid-rerank"
                else "not_applicable"
            ),
            "reranker_parent_policy": (
                "Maximum score over overlapping token windows "
                "of newline-joined parent segments"
                if args.mode == "hybrid-rerank"
                else "not_applicable"
            ),
            "parent_join_policy": (
                "Stored order with newline; "
                "no OCR correction or overlap reconstruction"
            ),
            "ranking_unit": "segments",
            "rrf_k": 60,
            "source_sha256": {
                path.name: hashlib.sha256(
                    path.read_bytes()
                ).hexdigest()
                for path in sorted(
                    Path(__file__).parent.glob("*.py")
                )
            },
            "packages": package_versions(),
        }
    )

    now = datetime.now(timezone.utc)

    folder = args.output_root / (
        now.strftime("%Y%m%dT%H%M%SZ")
        + "-"
        + uuid.uuid4().hex[:8]
    )

    report = publish(
        folder,
        index,
        queries[0],
        queries,
        args.mission,
        anchors,
        groups,
        scores,
        spans,
        ranking,
        settings,
    )

    (folder / "run.json").write_text(
        json.dumps(
            {
                args.query_id: [
                    item["segment_id"]
                    for item in ranking
                ]
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    check = verify_report(folder, index)

    print(
        json.dumps(
            {
                "status": "completed",
                "report": str(report.resolve()),
                "verification": check,
            },
            ensure_ascii=False,
            indent=2,
        )
    )

    if args.open_report:
        import os

        if os.name == "nt":
            os.startfile(str(report.resolve()))


def main():
    import importlib
    import sys

    extra_commands = {
        "review": (
            ".review",
            "Отбор выдержек и проверка повреждений текста",
        ),
        "relations": (
            ".relations",
            "Извлечение связей между приборами и назначениями",
        ),
        "audit": (
            ".audit",
            "Аудит извлечённых связей",
        ),
    }

    # Each component retains its own argument parser.
    # Import it only when its command is selected.
    if len(sys.argv) > 1 and sys.argv[1] in extra_commands:
        command = sys.argv[1]
        module_name, _ = extra_commands[command]
        module = importlib.import_module(
            module_name,
            package=__package__,
        )

        original_argv = sys.argv

        try:
            sys.argv = [
                f"{original_argv[0]} {command}",
                *original_argv[2:],
            ]
            module.main()
        finally:
            sys.argv = original_argv

        return

    parser = build_parser()

    # Add the component names to the common help.
    # Actual argument handling happens above.
    subparsers = next(
        action
        for action in parser._actions
        if isinstance(action, argparse._SubParsersAction)
    )

    for command, (_, description) in extra_commands.items():
        subparsers.add_parser(
            command,
            help=description,
            description=description,
        )

    args = parser.parse_args()

    try:
        if args.command == "verify":
            index = Index(args.index) if args.index else None

            print(
                json.dumps(
                    verify_report(args.report_dir, index),
                    indent=2,
                )
            )
            return

        if args.command == "evaluate":
            evaluate(args)
            return

        run_search(args)

    except Exception as exc:
        parser.exit(1, f"Failed: {exc}\n")

if __name__ == "__main__":
    main()
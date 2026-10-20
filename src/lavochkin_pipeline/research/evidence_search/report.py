"""Readable reports and verification of literal evidence quotations."""

import html
import json
import platform
from pathlib import Path

from .core import (
    context_groups,
    make_quote,
    parent_units,
    sha256,
    validate_quote,
)


def _selected_parents(index, anchors):
    """Return complete parent units in selection order."""
    anchors = list(dict.fromkeys(anchors))

    if not anchors:
        return []

    rank = {
        row: position
        for position, row in enumerate(anchors)
    }

    units = parent_units(index, anchors)

    units.sort(
        key=lambda unit: min(
            rank.get(row, len(anchors))
            for row in unit
        )
    )

    return units


def publish(
    folder,
    index,
    question,
    queries,
    mission,
    anchors,
    groups,
    scores,
    spans,
    candidates,
    settings,
):
    """Export complete selected parents with segment-local citations.

    Reranker windows are ranking diagnostics, not citation boundaries.
    Original segment texts are quoted without OCR correction.
    """
    units = _selected_parents(index, anchors)

    anchors = [
        row
        for unit in units
        for row in unit
    ]

    # Rebuild context after completing the selected parents.
    groups = context_groups(index, anchors)

    rows = sorted(
        {
            row
            for group in groups
            for row in group["rows"]
        }
    )

    settings = {
        **settings,
        "selection_unit": "source_id + parent_fragment_id",
        "top_k_unit": "parent_fragments",
        "citation_policy": (
            "Complete original segments of selected parents; "
            "segment-local character offsets"
        ),
        "summary_policy": (
            "Grouped literal quotations; "
            "no inferred instrument-purpose relations"
        ),
        "parent_join_policy": (
            "Stored segment order; no OCR correction "
            "or inferred global coordinates"
        ),
    }

    citations = {}
    evidence = []

    for number, row in enumerate(anchors, 1):
        record = index.records[row]

        citation = make_quote(
            record,
            start=0,
            end=len(record["text"]),
        )
        citation["id"] = f"E{number}"

        citations[row] = citation

        evidence.append(
            {
                "citation": citation,
                "vector_row": row,
                "ntrs_id": record["ntrs_id"],
                "source_id": record["source_id"],
                "parent_fragment_id": (
                    record["parent_fragment_id"]
                ),
                "score": scores.get(row),
            }
        )

    parents = []

    for unit in units:
        first = index.records[unit[0]]

        parents.append(
            {
                "source_id": first["source_id"],
                "parent_fragment_id": (
                    first["parent_fragment_id"]
                ),
                "segment_ids": [
                    index.records[row]["segment_id"]
                    for row in unit
                ],
                "citation_ids": [
                    citations[row]["id"]
                    for row in unit
                ],
            }
        )

    raw = {
        "schema": "evidence-search-1.0",
        "question": question,
        "queries": queries,
        "mission": mission,
        "mode": "extractive",
        "semantic_support_verified": False,
        "answer_completeness_verified": False,
        "selected_parent_count": len(units),
        "selected_segment_count": len(evidence),
        "index_path": str(index.path),
        "embedding_config": index.config,
        "index_files": index.manifest["files"],
        "settings": settings,
        "python": platform.python_version(),
        "parents": parents,
        "evidence": evidence,
        "groups": groups,
        "candidate_ranking": candidates,
        "records": [
            {
                **index.records[row],
                "vector_row": row,
            }
            for row in rows
        ],
    }

    # Validate before creating output artifacts.
    for item in evidence:
        validate_quote(
            index.records,
            item["citation"],
        )
        validate_quote(
            raw["records"],
            item["citation"],
        )

    lines = [
        "# Найденные свидетельства",
        "",
        f"Вопрос: {question}",
        "",
        f"Фильтр миссии: {mission or 'не задан'}",
        "",
        f"Выбрано родительских фрагментов: {len(units)}.",
        f"Цитируемых сегментов: {len(evidence)}.",
        "",
        "## Как читать результат",
        "",
        (
            "Ниже приведены дословные выдержки, отобранные поиском. "
            "Они не являются автоматически установленным полным "
            "ответом на вопрос."
        ),
        "",
        (
            "Совпадение цитаты с исходным сегментом проверяется "
            "отдельно от её релевантности, смысловой поддержки "
            "утверждения и исторической достоверности."
        ),
        "",
        "## Полные проверяемые цитаты",
        "",
    ]

    if not units:
        lines.extend(
            [
                (
                    "По заданному запросу и фильтру ничего не "
                    "отобрано. Это не доказывает отсутствие "
                    "сведений в коллекции."
                ),
                "",
            ]
        )

    for number, unit in enumerate(units, 1):
        first = index.records[unit[0]]

        lines.extend(
            [
                f"### Родительский фрагмент {number}",
                "",
                f"NTRS: `{first['ntrs_id']}`.",
                "",
                f"Источник: `{first['source_id']}`.",
                "",
                (
                    "Родительский фрагмент: "
                    f"`{first['parent_fragment_id']}`."
                ),
                "",
            ]
        )

        for row in unit:
            record = index.records[row]
            citation = citations[row]

            lines.extend(
                [
                    (
                        f"#### [{citation['id']}] "
                        f"Сегмент `{record['segment_id']}`"
                    ),
                    "",
                    (
                        "<pre>"
                        + html.escape(citation["quote"])
                        + "</pre>"
                    ),
                    "",
                    (
                        "Координаты внутри сегмента: "
                        f"{citation['local_start']}–"
                        f"{citation['local_end']}."
                    ),
                    "",
                ]
            )

    lines.extend(
        [
            "## Ограничения",
            "",
            (
                "- Фильтр миссии проверяет упоминание в источнике, "
                "а не принадлежность каждого фрагмента этой миссии."
            ),
            (
                "- Исходный OCR не исправляется. Повреждённые "
                "слова и числа не считаются восстановленными."
            ),
            (
                "- Оценка родительского фрагмента определяется "
                "лучшим окном реранкера. Она не означает, что "
                "каждый сегмент этого фрагмента релевантен."
            ),
            (
                "- Баллы ранжирования не являются вероятностями "
                "истинности. Порог достаточности свидетельств "
                "не откалиброван."
            ),
            (
                "- Страницы PDF и глобальные координаты цитат "
                "не выводятся из локальных смещений сегмента."
            ),
            (
                "- Порядок сегментов использует сохранённые "
                "поля start/end. Перекрытия и исходная вёрстка "
                "автоматически не восстанавливаются."
            ),
            (
                "- Разные NTRS ID сами по себе не доказывают "
                "независимость источников."
            ),
            "",
            "## Полный контекст",
            "",
        ]
    )

    for number, group in enumerate(groups, 1):
        lines.extend(
            [
                "<details>",
                (
                    f"<summary>Группа {number}: "
                    "контекст источника</summary>"
                ),
                "",
            ]
        )

        for row in group["rows"]:
            record = index.records[row]

            lines.extend(
                [
                    (
                        f"Сегмент `{record['segment_id']}`; "
                        f"source `{record['source_id']}`; "
                        f"parent `{record['parent_fragment_id']}`."
                    ),
                    "",
                    (
                        "Исходные поля start/end: "
                        f"{record['start']}/{record['end']}."
                    ),
                    "",
                    (
                        "<pre>"
                        + html.escape(record["text"])
                        + "</pre>"
                    ),
                    "",
                ]
            )

        lines.extend(["</details>", ""])

    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=False)

    (folder / "evidence.json").write_text(
        json.dumps(
            raw,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    (folder / "answer.md").write_text(
        "\n".join(lines),
        encoding="utf-8",
    )

    audit = {
        "schema": "evidence-audit-1.0",
        "quote_count": len(evidence),
        "selected_parent_count": len(units),
        "literal_citations_valid": True,
        "semantic_support_verified": False,
        "files": {},
    }

    for name in ("answer.md", "evidence.json"):
        path = folder / name

        audit["files"][name] = {
            "sha256": sha256(path),
            "bytes": path.stat().st_size,
        }

    (folder / "audit.json").write_text(
        json.dumps(audit, indent=2) + "\n",
        encoding="utf-8",
    )

    return folder / "answer.md"


def verify_report(folder, index=None):
    """Check artifact hashes and literal quotation correspondence.

    Without index, checks only the exported records.
    Does not verify semantic support or historical truth.
    """
    folder = Path(folder)

    audit = json.loads(
        (folder / "audit.json").read_text(
            encoding="utf-8-sig"
        )
    )

    files = audit.get("files")

    if (
        not isinstance(files, dict)
        or set(files) != {"answer.md", "evidence.json"}
    ):
        raise ValueError("Unexpected or missing artifact paths")

    for name, meta in files.items():
        path = folder / name

        if (
            sha256(path) != meta["sha256"]
            or path.stat().st_size != meta["bytes"]
        ):
            raise ValueError(f"Artifact changed: {name}")

    report = json.loads(
        (folder / "evidence.json").read_text(
            encoding="utf-8-sig"
        )
    )

    if report.get("schema") != "evidence-search-1.0":
        raise ValueError("Unsupported evidence report schema")

    for item in report["evidence"]:
        validate_quote(
            report["records"],
            item["citation"],
        )

        if index is not None:
            validate_quote(
                index.records,
                item["citation"],
            )

    if (
        index is not None
        and report["index_files"] != index.manifest["files"]
    ):
        raise ValueError("Different original index")

    return {
        "status": "verified",
        "quotes": len(report["evidence"]),
        "checked_against_original_index": index is not None,
        "semantic_support_verified": False,
    }
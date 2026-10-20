"""Model-independent retrieval, index validation, and citation contracts."""

from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import re

import numpy as np


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def sha256(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda: stream.read(8 * 1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def terms(text):
    text = re.sub(r"(?<=\w)-\s*\n\s*(?=\w)", "", text.lower())
    return re.findall(r"[a-z]+|\d+", text)


def mission_pattern(name):
    parts = terms(name)
    if not parts:
        raise ValueError("Mission cannot be empty")

    chunks = [
        r"[\s-]*".join(re.escape(c) for c in part)
        if part.isalpha()
        else re.escape(part)
        for part in parts
    ]

    return re.compile(
        r"(?<!\w)"
        + r"[\s\-\u2013\u2014]*".join(chunks)
        + r"(?!\w)",
        re.I,
    )


class Index:
    def __init__(self, path):
        self.path = Path(path).resolve()
        self.config = read_json(self.path / "config.json")
        self.manifest = read_json(self.path / "manifest.json")

        if (
            self.config.get("schema") != "research-embeddings-v1"
            or self.manifest.get("status") != "completed"
        ):
            raise ValueError("Unsupported schema or incomplete index")

        for key, value in self.config.items():
            if self.manifest.get(key) != value:
                raise ValueError(f"Config/manifest mismatch: {key}")

        if (
            self.config.get("model") != "BAAI/bge-large-en-v1.5"
            or self.config.get("document_prompt") != ""
            or self.config.get("normalize_embeddings") is not True
        ):
            raise ValueError(
                "This adapter requires normalized BGE-large-en-v1.5 "
                "document vectors without a prompt"
            )

        for name in ("vectors.npy", "segments.jsonl"):
            meta = self.manifest["files"][name]
            file_path = self.path / name

            if (
                file_path.stat().st_size != meta["bytes"]
                or sha256(file_path) != meta["sha256"]
            ):
                raise ValueError(f"Integrity check failed: {name}")

        self.vectors = np.load(
            self.path / "vectors.npy",
            mmap_mode="r",
            allow_pickle=False,
        )

        expected = (
            int(self.manifest["segments"]),
            int(self.manifest["dimension"]),
        )

        if (
            self.vectors.shape != expected
            or self.vectors.dtype != np.dtype(self.manifest["dtype"])
        ):
            raise ValueError("Vector shape/dtype mismatch")

        required = {
            "segment_id",
            "source_id",
            "parent_fragment_id",
            "ntrs_id",
            "start",
            "end",
            "text",
        }

        self.records = []

        with (self.path / "segments.jsonl").open(
            encoding="utf-8-sig"
        ) as stream:
            for line in stream:
                record = json.loads(line)

                if (
                    not required.issubset(record)
                    or not isinstance(record["text"], str)
                    or not isinstance(record["start"], int)
                    or not isinstance(record["end"], int)
                    or record["start"] < 0
                    or record["end"] < record["start"]
                ):
                    raise ValueError("Invalid segment record")

                self.records.append(record)

        if (
            len(self.records) != len(self.vectors)
            or not self.records
        ):
            raise ValueError("Empty index or segment count mismatch")

        self.by_id = {
            record["segment_id"]: row
            for row, record in enumerate(self.records)
        }

        if len(self.by_id) != len(self.records):
            raise ValueError("Duplicate segment IDs")

        self.groups = defaultdict(list)

        for row, record in enumerate(self.records):
            self.groups[record["source_id"]].append(row)

        self.positions = {}

        for rows in self.groups.values():
            rows.sort(
                key=lambda row: (
                    self.records[row]["start"],
                    self.records[row]["end"],
                    row,
                )
            )
            self.positions.update(
                {row: position for position, row in enumerate(rows)}
            )

        self.norms = np.empty(
            len(self.records),
            dtype=np.float32,
        )

        for start in range(0, len(self.records), 4096):
            block = np.asarray(self.vectors[start:start + 4096])
            norms = np.linalg.norm(block, axis=1)

            if (
                not np.isfinite(block).all()
                or not np.isfinite(norms).all()
                or np.any(norms <= 0)
            ):
                raise ValueError(
                    f"Non-finite or zero vectors near row {start}"
                )

            self.norms[start:start + len(block)] = norms

    def eligible(self, mission=None):
        if not mission:
            return np.arange(len(self.records))

        pattern = mission_pattern(mission)

        sources = {
            record["source_id"]
            for record in self.records
            if pattern.search(record["text"])
        }

        return np.array(
            [
                row
                for row, record in enumerate(self.records)
                if record["source_id"] in sources
            ],
            dtype=np.int64,
        )

    def dense(self, query_vectors):
        queries = np.asarray(
            query_vectors,
            dtype=np.float32,
        )

        if (
            queries.ndim != 2
            or queries.shape[1] != self.vectors.shape[1]
            or not np.isfinite(queries).all()
        ):
            raise ValueError("Invalid query vector shape/values")

        norms = np.linalg.norm(queries, axis=1)

        if np.any(norms <= 0):
            raise ValueError("Zero query vector")

        queries = queries / norms[:, None]

        scores = np.empty(
            (len(self.records), len(queries)),
            dtype=np.float32,
        )

        for start in range(0, len(self.records), 4096):
            block = np.asarray(self.vectors[start:start + 4096])
            scores[start:start + len(block)] = (
                block @ queries.T
            ) / self.norms[start:start + len(block), None]

        return scores

    def neighbors(self, row, radius=1):
        rows = self.groups[self.records[row]["source_id"]]
        position = self.positions[row]

        return rows[
            max(0, position - radius):position + radius + 1
        ]


class BM25:
    def __init__(self, records):
        self.lengths = np.zeros(
            len(records),
            dtype=np.float64,
        )
        self.postings = defaultdict(list)

        for row, record in enumerate(records):
            words = terms(record["text"])
            self.lengths[row] = len(words)

            for word, count in Counter(words).items():
                self.postings[word].append((row, count))

        self.average = max(
            float(self.lengths.mean()),
            1.0,
        )

    def score(self, query):
        values = np.zeros(
            len(self.lengths),
            dtype=np.float64,
        )

        for word in set(terms(query)):
            entries = self.postings.get(word, [])

            if not entries:
                continue

            rows = np.array([row for row, _ in entries])
            frequencies = np.array(
                [count for _, count in entries],
                dtype=float,
            )

            idf = math.log1p(
                (len(values) - len(entries) + 0.5)
                / (len(entries) + 0.5)
            )

            values[rows] += (
                idf * frequencies * 2.5
                / (
                    frequencies
                    + 1.5
                    * (
                        0.25
                        + 0.75 * self.lengths[rows] / self.average
                    )
                )
            )

        return values


def fuse(rankings, limit, k=60):
    scores = defaultdict(float)

    for ranking in rankings:
        for rank, row in enumerate(ranking, 1):
            scores[int(row)] += 1 / (k + rank)

    ordered = sorted(
        scores,
        key=lambda row: (-scores[row], row),
    )[:limit]

    return ordered, dict(scores)


def retrieve(
    index,
    bm25,
    queries,
    vectors,
    limit=120,
    mission=None,
    mode="hybrid",
):
    pool = index.eligible(mission)

    if not len(pool):
        return [], {}, {}

    dense = index.dense(vectors) if mode != "lexical" else None
    rankings = []
    diagnostics = {}

    for query_number, query in enumerate(queries):
        if mode != "lexical":
            order = pool[
                np.argsort(
                    -dense[pool, query_number],
                    kind="stable",
                )
            ][:max(limit * 3, 300)]

            rankings.append(order)

        if mode != "dense":
            lexical = bm25.score(query)
            order = pool[
                np.argsort(
                    -lexical[pool],
                    kind="stable",
                )
            ]

            rankings.append(
                order[lexical[order] > 0][:max(limit * 3, 300)]
            )

    rows, scores = fuse(rankings, limit)

    for row in rows:
        diagnostics[row] = {"rrf": scores[row]}

        if dense is not None:
            diagnostics[row]["cosine_per_query"] = [
                float(value)
                for value in dense[row]
            ]

    return rows, scores, diagnostics


def fingerprint(text):
    words = terms(text)

    if len(words) < 5:
        return {tuple(words)} if words else set()

    return {
        tuple(words[position:position + 5])
        for position in range(len(words) - 4)
    }


def similar(first, second, threshold=0.9):
    return bool(
        first
        and second
        and len(first & second) / min(len(first), len(second))
        >= threshold
    )


def parent_units(index, rows):
    """Return complete parent fragments without crossing sources."""
    wanted = {
        (
            index.records[row]["source_id"],
            index.records[row]["parent_fragment_id"],
        )
        for row in rows
    }

    grouped = {key: [] for key in wanted}

    for row, record in enumerate(index.records):
        key = (
            record["source_id"],
            record["parent_fragment_id"],
        )

        if key in grouped:
            grouped[key].append(row)

    return [
        sorted(
            grouped[key],
            key=lambda row: (
                index.records[row]["start"],
                index.records[row]["end"],
                row,
            ),
        )
        for key in sorted(grouped)
    ]


def parent_text(index, rows):
    """Join stored segment texts and preserve their local mapping.

    Mapping entries are (vector_row, assembled_start, assembled_end).
    These offsets belong to the assembled text, not the original PDF.
    No OCR repair or overlap reconstruction is performed.
    """
    parts = []
    mapping = []
    position = 0

    for row in rows:
        if parts:
            parts.append("\n")
            position += 1

        text = index.records[row]["text"]
        start = position

        parts.append(text)
        position += len(text)
        mapping.append((row, start, position))

    return "".join(parts), mapping


def select(index, ordered, limit=8):
    """Select parent fragments and retain all their original segments."""
    if type(limit) is not int or limit < 1:
        raise ValueError("limit must be a positive integer")

    units = parent_units(index, ordered)

    unit_for_row = {
        row: unit
        for unit in units
        for row in unit
    }

    chosen = []
    seen_fingerprints = []
    selected_parents = set()

    for row in ordered:
        record = index.records[row]
        key = (
            record["source_id"],
            record["parent_fragment_id"],
        )

        if key in selected_parents:
            continue

        unit = unit_for_row[row]
        text, _ = parent_text(index, unit)
        current = fingerprint(text)

        if any(
            similar(current, previous)
            for previous in seen_fingerprints
        ):
            continue

        chosen.extend(unit)
        seen_fingerprints.append(current)
        selected_parents.add(key)

        if len(selected_parents) >= limit:
            break

    return chosen


def context_groups(index, anchors, radius=1):
    groups = []

    for anchor in anchors:
        members = set(index.neighbors(anchor, radius))

        overlapping = [
            group
            for group in groups
            if group["rows"] & members
        ]

        group = {
            "anchors": {anchor},
            "rows": members,
        }

        for previous in overlapping:
            group["anchors"].update(previous["anchors"])
            group["rows"].update(previous["rows"])
            groups.remove(previous)

        groups.append(group)

    rank = {
        row: position
        for position, row in enumerate(anchors)
    }

    groups.sort(
        key=lambda group: min(
            rank[row]
            for row in group["anchors"]
        )
    )

    result = []

    for group in groups:
        result.append(
            {
                "anchors": sorted(
                    group["anchors"],
                    key=rank.get,
                ),
                "rows": sorted(
                    group["rows"],
                    key=lambda row: (
                        index.records[row]["start"],
                        index.records[row]["end"],
                        row,
                    ),
                ),
            }
        )

    return result


def validate_quote(records, quote):
    by_id = {
        record["segment_id"]: record
        for record in records
    }

    if (
        not isinstance(quote, dict)
        or not isinstance(quote.get("segment_id"), str)
    ):
        raise ValueError("Invalid citation object")

    record = by_id.get(quote["segment_id"])
    start = quote.get("local_start")
    end = quote.get("local_end")

    if (
        record is None
        or type(start) is not int
        or type(end) is not int
        or not 0 <= start < end <= len(record["text"])
    ):
        raise ValueError(
            "Unknown source or invalid segment-local offsets"
        )

    if quote.get("quote") != record["text"][start:end]:
        raise ValueError("Quote does not match the original segment")

    expected = hashlib.sha256(
        quote["quote"].encode("utf-8")
    ).hexdigest()

    if quote.get("sha256") != expected:
        raise ValueError("Quote hash mismatch")

    return True


def make_quote(record, start=0, end=None):
    end = len(record["text"]) if end is None else end

    quote = {
        "segment_id": record["segment_id"],
        "local_start": start,
        "local_end": end,
        "quote": record["text"][start:end],
    }

    quote["sha256"] = hashlib.sha256(
        quote["quote"].encode("utf-8")
    ).hexdigest()

    validate_quote([record], quote)

    return quote


def ranking_metrics(ranked, judgments, k=10):
    relevant = {
        key: float(value)
        for key, value in judgments.items()
        if float(value) > 0
    }

    if not relevant:
        raise ValueError(
            "Positive judgments required for retrieval metrics"
        )

    seen = set()
    ranking = []

    for segment_id in ranked:
        if segment_id not in seen:
            ranking.append(segment_id)
            seen.add(segment_id)

    top = ranking[:k]

    found = sum(
        segment_id in relevant
        for segment_id in top
    )

    dcg = sum(
        (2 ** relevant.get(segment_id, 0) - 1)
        / math.log2(position + 2)
        for position, segment_id in enumerate(top)
    )

    ideal = sorted(
        relevant.values(),
        reverse=True,
    )[:k]

    idcg = sum(
        (2 ** grade - 1) / math.log2(position + 2)
        for position, grade in enumerate(ideal)
    )

    reciprocal_rank = next(
        (
            1 / (position + 1)
            for position, segment_id in enumerate(top)
            if segment_id in relevant
        ),
        0.0,
    )

    return {
        "recall": found / len(relevant),
        "precision": found / k,
        "mrr": reciprocal_rank,
        "ndcg": dcg / idcg if idcg else 0.0,
    }
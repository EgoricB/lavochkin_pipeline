"""Offline-only model adapters; no model downloads or device fallback."""

import gc

import numpy as np


PREFIX = "Represent this sentence for searching relevant passages: "
RERANKER = "BAAI/bge-reranker-v2-m3"
REVISION = "953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e"


def device_name(requested):
    import torch

    if requested == "auto":
        return "cuda" if torch.cuda.is_available() else "cpu"

    if requested == "cuda" and not torch.cuda.is_available():
        raise ValueError("GPU requested but not available")

    if requested not in {"cuda", "cpu"}:
        raise ValueError(f"Unsupported device: {requested}")

    return requested


def encode(config, queries, device):
    import torch
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(
        config["model"],
        revision=config["revision"],
        local_files_only=True,
        device=device,
    )

    try:
        for query in queries:
            tokens = model.tokenizer(
                PREFIX + query,
                truncation=False,
            )["input_ids"]

            if len(tokens) > model.max_seq_length:
                raise ValueError(
                    "Query exceeds embedding token budget"
                )

        values = model.encode(
            [PREFIX + query for query in queries],
            prompt="",
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )

        if not np.isfinite(values).all():
            raise ValueError("Non-finite query embeddings")

        return values

    finally:
        del model
        gc.collect()

        if torch.cuda.is_available():
            torch.cuda.empty_cache()


def split_exact(text, tokenizer, budget, overlap=64):
    """Return character spans for overlapping token windows."""
    if type(budget) is not int or budget < 1:
        raise ValueError("Token budget must be a positive integer")

    if type(overlap) is not int or overlap < 0:
        raise ValueError("Overlap must be a nonnegative integer")

    encoded = tokenizer(
        text,
        add_special_tokens=False,
        return_offsets_mapping=True,
        truncation=False,
    )

    offsets = encoded["offset_mapping"]

    if not offsets:
        return []

    step = max(
        1,
        budget - min(overlap, budget // 4),
    )

    slices = []

    for position in range(0, len(offsets), step):
        right = min(position + budget, len(offsets))
        start = offsets[position][0]
        end = offsets[right - 1][1]

        if end > start:
            slices.append((start, end))

        if right == len(offsets):
            break

    return slices


class Reranker:
    def __init__(self, device, max_length=1024):
        from huggingface_hub import snapshot_download
        from transformers import (
            AutoModelForSequenceClassification,
            AutoTokenizer,
        )

        if type(max_length) is not int or max_length < 1:
            raise ValueError(
                "max_length must be a positive integer"
            )

        path = snapshot_download(
            RERANKER,
            revision=REVISION,
            local_files_only=True,
            allow_patterns=[
                "*.json",
                "*.safetensors",
                "tokenizer*",
                "sentencepiece*",
                "*.model",
                "vocab*",
                "merges*",
            ],
        )

        self.tokenizer = AutoTokenizer.from_pretrained(
            path,
            local_files_only=True,
            use_fast=True,
        )

        if not self.tokenizer.is_fast:
            raise ValueError(
                "Fast tokenizer required for exact span mapping"
            )

        self.model = (
            AutoModelForSequenceClassification.from_pretrained(
                path,
                local_files_only=True,
            )
            .to(device)
            .eval()
        )

        self.device = device
        self.max_length = max_length
        self.parent_window_scores = []

    def close(self):
        import torch

        if hasattr(self, "model"):
            del self.model

        gc.collect()

        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    def score(self, query, index, rows, batch_size=2):
        """Score complete parents and map scores to original segments.

        Each parent receives the maximum score of its token windows.
        Returned citation spans remain segment-local.
        """
        import torch

        from .core import parent_text, parent_units

        if not hasattr(self, "model"):
            raise RuntimeError("Reranker has been closed")

        if type(batch_size) is not int or batch_size < 1:
            raise ValueError(
                "batch_size must be a positive integer"
            )

        self.parent_window_scores = []

        query_length = len(
            self.tokenizer(
                query,
                add_special_tokens=False,
            )["input_ids"]
        )

        budget = min(
            768,
            self.max_length
            - query_length
            - self.tokenizer.num_special_tokens_to_add(pair=True)
            - 16,
        )

        if budget < 64:
            raise ValueError("Query too long for reranker")

        units = parent_units(index, rows)
        windows = []

        for unit_number, unit in enumerate(units):
            text, _ = parent_text(index, unit)

            for start, end in split_exact(
                text,
                self.tokenizer,
                budget,
            ):
                windows.append(
                    (
                        unit_number,
                        start,
                        end,
                        text[start:end],
                    )
                )

        best = {}

        for first in range(0, len(windows), batch_size):
            block = windows[first:first + batch_size]

            batch = self.tokenizer(
                [query] * len(block),
                [window[3] for window in block],
                padding=True,
                truncation=False,
                return_tensors="pt",
            )

            if batch["input_ids"].shape[1] > self.max_length:
                raise ValueError(
                    "Tokenizer budget exceeded; "
                    "no silent truncation was applied"
                )

            batch = batch.to(self.device)

            try:
                with torch.inference_mode():
                    values = (
                        self.model(**batch)
                        .logits
                        .reshape(-1)
                        .float()
                        .cpu()
                        .numpy()
                    )

            except torch.OutOfMemoryError as exc:
                raise RuntimeError(
                    "GPU out of memory. Retry with "
                    "--batch-size 1 or --device cpu"
                ) from exc

            if len(values) != len(block):
                raise ValueError(
                    "Expected one reranker score per window"
                )

            if not np.isfinite(values).all():
                raise ValueError("Non-finite reranker logits")

            for window, value in zip(block, values):
                unit_number, start, end, _ = window
                score = float(value)

                best[unit_number] = max(
                    best.get(unit_number, float("-inf")),
                    score,
                )

                self.parent_window_scores.append(
                    {
                        "segment_ids": [
                            index.records[row]["segment_id"]
                            for row in units[unit_number]
                        ],
                        "parent_text_start": start,
                        "parent_text_end": end,
                        "score": score,
                    }
                )

        scores = {}
        spans = {}

        for unit_number, score in best.items():
            for row in units[unit_number]:
                scores[row] = score
                spans[row] = (
                    0,
                    len(index.records[row]["text"]),
                )

        return scores, spans
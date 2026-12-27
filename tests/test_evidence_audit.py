import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np

from lavochkin_pipeline.research.evidence_search import audit, core, review


class AuditTests(unittest.TestCase):
    def setUp(self):
        self.segments = [
            {"text": "Luna 10 used a detector. The detector measured X-rays.",
             "segment_id": "s1", "source_id": "a", "ntrs_id": "101"},
            {"text": "spectrometer " + "x" * 12000,
             "segment_id": "s2", "source_id": "b", "ntrs_id": "102"},
        ]
        self.blocks = [
            {"id": f"P{i}B1", "source_id": segment["source_id"],
             "ntrs_id": segment["ntrs_id"], "citation": core.make_quote(segment)}
            for i, segment in enumerate(self.segments, 1)
        ]

    def test_per_role_diagnostics(self):
        response = {
            "decision": "extractable",
            "instrument_anchor": {"block_id": "P1B1", "quote": "detector"},
            "purpose_anchor": {"block_id": "P1B1", "quote": "unknown"},
            "mission_anchor": {"block_id": "P1B1", "quote": "Luna 10"},
        }
        result = audit.ground_fact(
            {"instrument": "detector"}, response, {"P1B1": self.blocks[0]},
            {"s1": self.segments[0]}, "Luna 10",
        )
        self.assertEqual(result["status"], "review")
        self.assertEqual(set(result["anchor_errors"]), {"instrument_anchor", "purpose_anchor"})
        self.assertIn("Ambiguous", result["anchor_errors"]["instrument_anchor"])
        self.assertIn("absent", result["anchor_errors"]["purpose_anchor"])

    def test_every_short_circuit_is_checkpointed(self):
        facts = [
            {"instrument": "detector", "evidence_ids": ["P1B1"]},
            {"instrument": "no context", "evidence_ids": []},
            {"instrument": "apparatus", "evidence_ids": ["P1B1"]},
            {"instrument": "absent", "evidence_ids": ["P1B1"]},
            {"instrument": "spectrometer", "evidence_ids": ["P2B1"]},
        ]
        index = SimpleNamespace(manifest={"files": {}}, records=self.segments)
        responses = [
            {"models": [{"name": "local"}]},
            {"done": True, "message": {"content": '{"decision":"reject"}'}},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            args = SimpleNamespace(facts=root / "facts.json", output_root=root / "out",
                                   model="local", open_report=False)
            args.facts.write_text(json.dumps({
                "input_report": str(root), "index_files": {}, "mission": "Luna 10",
                "question": "Test", "facts": facts, "blocks": self.blocks,
            }), encoding="utf-8")
            (root / "evidence.json").write_text('{"index_path":"unused"}', encoding="utf-8")
            with patch.object(core, "Index", return_value=index), \
                 patch.object(audit, "http", side_effect=responses) as http, \
                 redirect_stdout(io.StringIO()):
                audit.run(args)
            self.assertEqual(http.call_count, 2)
            folder, = args.output_root.iterdir()
            saved = core.read_json(folder / "checkpoint.json")
            completed = core.read_json(folder / "audit-results.json")
            self.assertEqual(saved["results"], completed["results"])
            self.assertEqual(saved["calls"], completed["calls"])
            self.assertEqual([r["status"] for r in saved["results"]],
                             ["rejected", "rejected", "rejected", "review", "review"])
            self.assertFalse((folder / "checkpoint.json.tmp").exists())

    def test_oversized_excerpts_keep_all_windows(self):
        class Tokenizer:
            def num_special_tokens_to_add(self, pair):
                return 2

            def __call__(self, text, **kwargs):
                return {"input_ids": list(text) + [1, 2],
                        "offset_mapping": [(i, i + 1) for i in range(len(text))]}

        def encode(chunks, **kwargs):
            self.assertEqual(chunks, ["abcd", "efgh", "ab"])
            return np.array([[1., 0.], [0., 1.], [1., 0.]])

        model = SimpleNamespace(max_seq_length=6, tokenizer=Tokenizer(), encode=encode)
        proposals = [{"text": "abcdefgh"}, {"text": "ab"}]
        a, b = review.proposal_vectors(proposals, model)
        np.testing.assert_allclose(a, [2 ** -.5, 2 ** -.5])
        np.testing.assert_allclose(b, [1., 0.])
        self.assertEqual([p["embedding_windows"] for p in proposals], [2, 1])
